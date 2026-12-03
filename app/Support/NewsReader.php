<?php

namespace App\Support;

use DOMDocument;
use DOMElement;
use DOMXPath;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;

/**
 * Opens a story's article: follows Google's redirect to the publisher, then
 * takes the page's cover picture and its paragraphs.
 *
 * Measured on one morning's picks before this was written: eleven of twelve
 * publishers answered and every one of those offered a cover picture; one
 * (Bisnis.com) turns automated requests away. So every failure is a null, and
 * the story is shown without a picture or a summary rather than not at all.
 *
 * The picture is the publisher's. It is shown here the way a link preview
 * would be, inside a tool only the team can open — not saved, and not for
 * reuse in the team's own posts.
 */
final class NewsReader
{
    /** Characters of article text below which there is nothing to summarise. */
    public const ENOUGH = 400;

    /** Characters kept: the lede and the body, not the related links under it. */
    private const KEEP = 6000;

    public function __construct(
        private readonly GoogleNews $google,
        private readonly int $timeout,
    ) {}

    public static function make(): self
    {
        return new self(GoogleNews::make(), (int) config('news.feed.timeout'));
    }

    public function read(string $url): ?NewsArticle
    {
        $address = $this->google->resolve($url);

        if ($address === null || ! $this->public($address)) {
            return null;
        }

        try {
            $response = Http::timeout($this->timeout)
                ->withHeaders(['User-Agent' => GoogleNews::AGENT, 'Accept-Language' => 'id,en;q=0.8'])
                ->get($address);
        } catch (ConnectionException) {
            return null;
        }

        if (! $response->successful()) {
            return null;
        }

        return $this->parse($response->body(), $address);
    }

    public function parse(string $html, string $address): NewsArticle
    {
        $document = new DOMDocument;
        $previous = libxml_use_internal_errors(true);

        /* The encoding declaration is for libxml, which otherwise reads a
           page without one as Latin-1 and mangles every accented name. */
        $document->loadHTML('<?xml encoding="UTF-8">'.$html, LIBXML_NONET | LIBXML_NOERROR | LIBXML_NOWARNING);

        libxml_clear_errors();
        libxml_use_internal_errors($previous);

        $path = new DOMXPath($document);

        $image = $this->first($path, [
            '//meta[@property="og:image"]/@content',
            '//meta[@name="og:image"]/@content',
            '//meta[@name="twitter:image"]/@content',
        ]);

        $paragraphs = [];

        foreach ($path->query('//p') ?: [] as $node) {
            if (! $node instanceof DOMElement) {
                continue;
            }

            $line = trim((string) preg_replace('/\s+/u', ' ', $node->textContent));

            /* Short lines are bylines, captions and share buttons. */
            if (mb_strlen($line) >= 60) {
                $paragraphs[] = $line;
            }
        }

        return new NewsArticle(
            url: $address,
            image: $image !== null ? $this->absolute($image, $address) : null,
            text: mb_substr(implode("\n", array_unique($paragraphs)), 0, self::KEEP),
        );
    }

    /** @param  list<string>  $queries */
    private function first(DOMXPath $path, array $queries): ?string
    {
        foreach ($queries as $query) {
            $nodes = $path->query($query);
            $value = $nodes === false ? '' : trim((string) $nodes->item(0)?->nodeValue);

            if ($value !== '') {
                return $value;
            }
        }

        return null;
    }

    /** A cover picture given relative to the page, made whole. */
    private function absolute(string $image, string $page): ?string
    {
        if (str_starts_with($image, '//')) {
            $image = (parse_url($page, PHP_URL_SCHEME) ?: 'https').':'.$image;
        } elseif (str_starts_with($image, '/')) {
            $image = parse_url($page, PHP_URL_SCHEME).'://'.parse_url($page, PHP_URL_HOST).$image;
        }

        return preg_match('#^https?://#i', $image) ? $image : null;
    }

    /**
     * Whether an address is somewhere on the public internet.
     *
     * The address comes back from Google, not from the team, but it is still
     * fetched from the server; one that points inside the network is refused.
     */
    private function public(string $address): bool
    {
        $scheme = strtolower((string) parse_url($address, PHP_URL_SCHEME));
        $host = (string) parse_url($address, PHP_URL_HOST);

        if (! in_array($scheme, ['http', 'https'], true) || $host === '' || strtolower($host) === 'localhost') {
            return false;
        }

        $ip = filter_var($host, FILTER_VALIDATE_IP) ? $host : gethostbyname($host);

        /* A name that does not resolve fails at the request itself. */
        if (! filter_var($ip, FILTER_VALIDATE_IP)) {
            return true;
        }

        return filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE) !== false;
    }
}
