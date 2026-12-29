<?php

use GuzzleHttp\Promise\PromiseInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Sleep;

// Fake both services using Laravel's HTTP client. No network or API spend.

/** One RSS answer, shaped the way Google News writes it, an hour apart from $from (UTC). */
function rss(array $titles, string $from = '2026-12-02 10:00:00'): string
{
    $items = collect($titles)->map(function (string $title, int $i) use ($from) {
        [, $source] = explode(' - ', $title, 2) + [1 => ''];
        $title = htmlspecialchars($title, ENT_XML1);
        $source = htmlspecialchars($source, ENT_XML1);

        return "<item><title>{$title}</title>"
            .'<link>https://news.google.com/rss/articles/'.articleId(html_entity_decode($title, ENT_XML1)).'?oc=5</link>'
            .'<pubDate>'.Carbon::parse($from, 'UTC')->addHours($i)->toRfc7231String().'</pubDate>'
            ."<description>{$title}</description>"
            ."<source url=\"https://example.test\">{$source}</source></item>";
    })->implode('');

    return '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel>'.$items.'</channel></rss>';
}

/** The id Google News would give a headline's article, stable per headline. */
function articleId(string $title): string
{
    return 'CBMi'.substr(md5($title), 0, 16);
}

/** A publisher's page: a cover picture and the paragraphs given. */
function articlePage(string $text, ?string $image = 'https://img.test/cover.jpg'): string
{
    $meta = $image === null ? '' : '<meta property="og:image" content="'.$image.'">';
    $paragraphs = collect(explode("\n", $text))->map(fn (string $line) => "<p>{$line}</p>")->implode('');

    return "<html><head>{$meta}</head><body><nav><p>Menu</p></nav>{$paragraphs}</body></html>";
}

/** Article text long enough to be worth summarising. */
function articleText(string $about): string
{
    return collect(range(1, 6))
        ->map(fn (int $i) => "Paragraf {$i} berita tentang {$about}, cukup panjang untuk dibaca sebagai isi artikel.")
        ->implode("\n");
}

/**
 * Google News answering each search, and the old sheet answering with the
 * rows given — or not at all, when there are none.
 *
 * Articles are opened the way the real thing does it: Google's redirect page,
 * then its internal decoder, then the publisher at https://publisher.test/.
 * A headline with no page in $articles leads nowhere.
 *
 * @param  array<string, array<int, string>>  $answers  keyed by search
 * @param  array<int, array<int, string>>|null  $sheet  rows of Tanggal, Judul, Skor
 * @param  array<string, string>  $articles  publisher pages, keyed by raw headline
 */
function fakeGoogleNews(array $answers, ?array $sheet = null, string $from = '2026-12-02 10:00:00', array $articles = []): void
{
    $pages = collect($articles)->mapWithKeys(fn (string $page, string $title) => [articleId($title) => $page]);

    Http::fake([
        'news.google.com/rss/search*' => function ($request) use ($answers, $from) {
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);
            $search = preg_replace('/ (when|after):.*$/', '', $query['q']);

            return Http::response(rss($answers[$search] ?? [], $from));
        },
        'news.google.com/rss/articles/*' => function ($request) use ($pages) {
            $id = basename((string) parse_url($request->url(), PHP_URL_PATH));

            return $pages->has($id)
                ? Http::response('<c-wiz><div data-n-a-id="'.$id.'" data-n-a-ts="1796265421" data-n-a-sg="AdwtSYsig"></div></c-wiz>')
                : Http::response('', 404);
        },
        'news.google.com/_/DotsSplashUi/*' => function ($request) {
            $ask = json_decode(json_decode($request['f.req'], true)[0][0][1], true);
            $answer = json_encode([['wrb.fr', 'Fbv4je', json_encode(['garturlres', 'https://publisher.test/'.$ask[2], 1]), null, null, null, 'generic']]);

            return Http::response(")]}'\n\n".$answer);
        },
        'publisher.test/*' => function ($request) use ($pages) {
            $id = basename((string) parse_url($request->url(), PHP_URL_PATH));

            return $pages->has($id) ? Http::response($pages[$id]) : Http::response('', 404);
        },
        'docs.google.com/*' => $sheet === null
            ? Http::response('', 404)
            : Http::response("Tanggal,Judul,Link,Skor,Kategori,Ringkasan\n".collect($sheet)
                ->map(fn (array $row) => '"'.$row[0].'","'.$row[1].'",,'.$row[2].',Regulasi,')
                ->implode("\n")),
    ]);
}

function openAiSays(array $answer): PromiseInterface
{
    return Http::response([
        'status' => 'completed',
        'output' => [
            ['type' => 'reasoning', 'summary' => []],
            ['type' => 'message', 'content' => [['type' => 'output_text', 'text' => json_encode($answer)]]],
        ],
        'usage' => [
            'input_tokens' => 1200, 'output_tokens' => 300,
            'input_tokens_details' => ['cached_tokens' => 1024],
        ],
    ]);
}

function openAiScores(array $items): PromiseInterface
{
    return openAiSays(['items' => $items]);
}

function openAiSummaries(array $items): PromiseInterface
{
    return openAiSays(['items' => $items]);
}

function openAiPicks(array $picks): PromiseInterface
{
    return openAiSays(['picks' => $picks]);
}

/** @return list<PromiseInterface> Both the first call and its one retry fail. */
function openAiOutage(): array
{
    Sleep::fake();

    return [Http::response([], 500), Http::response([], 500)];
}

function fakeOpenAI(array $responses): ArrayObject
{
    $sent = new ArrayObject;
    $sequence = Http::sequence($responses);
    Http::fake([
        'https://api.openai.com/v1/responses' => function ($request) use ($sequence, $sent) {
            $sent[] = $request;

            return $sequence($request);
        },
    ]);

    return $sent;
}

/** @return array<int, array<string, string>> */
function reviewRows(): array
{
    $file = collect(Storage::disk('local')->files('news-review'))->sole();
    $lines = array_map('str_getcsv', preg_split('/\R/', trim(ltrim(Storage::disk('local')->get($file), "\u{FEFF}"))));
    $head = array_shift($lines);

    return array_map(fn (array $line) => array_combine($head, $line), $lines);
}
