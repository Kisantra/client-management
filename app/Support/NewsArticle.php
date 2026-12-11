<?php

namespace App\Support;

/**
 * What a publisher's page gave up when it was opened.
 */
final readonly class NewsArticle
{
    public function __construct(
        /** The publisher's own address, after Google's redirect. */
        public string $url,
        /** The cover picture the page offers to link previews, if any. */
        public ?string $image,
        /** The article's paragraphs, trimmed; empty behind a paywall or a wall of script. */
        public string $text,
    ) {}

    /** Enough text to summarise without guessing at the rest. */
    public function readable(): bool
    {
        return mb_strlen($this->text) >= NewsReader::ENOUGH;
    }
}
