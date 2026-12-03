<?php

namespace App\Support;

use Carbon\CarbonInterface;

/**
 * One story as Google News reported it, before anyone has judged it.
 */
final readonly class NewsStory
{
    /**
     * @param  list<string>  $queries  The searches that found it, first finder first.
     */
    public function __construct(
        public string $fingerprint,
        public string $title,
        public string $source,
        public ?string $url,
        public CarbonInterface $publishedAt,
        public array $queries,
    ) {}

    /** The same story, noted as found by one more search. */
    public function alsoFoundBy(string $query): self
    {
        return new self(
            $this->fingerprint,
            $this->title,
            $this->source,
            $this->url,
            $this->publishedAt,
            [...$this->queries, $query],
        );
    }
}
