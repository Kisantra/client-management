<?php

namespace App\Support;

use DateTimeImmutable;
use DateTimeZone;
use RuntimeException;

/** A feed asking us to wait. Never include the response body or header in the message. */
final class NewsFeedBusy extends RuntimeException
{
    /** A longer or unrecognised delay defers the search to a later run. */
    public readonly ?int $seconds;

    public function __construct(int $status, string $retryAfter)
    {
        parent::__construct("Google News menjawab {$status}.");

        $seconds = self::delay($retryAfter);
        $this->seconds = $seconds !== null && $seconds <= 60 ? $seconds : null;
    }

    private static function delay(string $value): ?int
    {
        if (ctype_digit($value)) {
            return (int) $value;
        }

        $until = DateTimeImmutable::createFromFormat(DATE_RFC7231, $value, new DateTimeZone('UTC'));
        if (! $until || $until->format(DATE_RFC7231) !== $value) {
            return null;
        }

        return max(0, $until->getTimestamp() - now()->getTimestamp());
    }
}
