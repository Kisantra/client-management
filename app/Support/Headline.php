<?php

namespace App\Support;

/**
 * A Google News headline, taken apart.
 *
 * Google News writes the publisher onto the end of every headline ("… -
 * DDTCNews") and hands out a fresh redirect link each time a story is seen, so
 * the title is the only thing that says two rows are the same story. Both ways
 * the feed arrives — the team's old sheet and the RSS search — read titles
 * through here, so a story seen by one is recognised by the other.
 */
final class Headline
{
    /**
     * The publisher, which Google News only records as the tail of the title.
     *
     * Some outlets carry a dash of their own ("IKPI | Ikatan Konsultan Pajak
     * Indonesia"), so the split is on the last one, and a tail long enough to
     * be part of the headline is not a publisher at all.
     */
    public static function publisher(string $title): string
    {
        $cut = mb_strrpos($title, ' - ');

        if ($cut === false) {
            return 'Tanpa sumber';
        }

        $tail = trim(mb_substr($title, $cut + 3));

        return $tail === '' || mb_strlen($tail) > 60 ? 'Tanpa sumber' : $tail;
    }

    /**
     * The headline with the outlet's own tags taken off the end of it.
     *
     * Google News sometimes appends two of them, not one — "… - MUI - Majelis
     * Ulama Indonesia", "… - radarutara.disway.id - Disway", "… - Market -
     * Bloomberg Technoz". Taking only the last leaves a headline ending in a
     * bare domain, which reads as a bug on the page.
     *
     * So after the publisher comes off, further trailing segments come off too
     * — but only single tokens. A segment with a space in it ("- Sebuah
     * Tinjauan") is part of the headline, and stripping it would be this class
     * rewriting the news.
     */
    public static function title(string $title): string
    {
        if (self::publisher($title) === 'Tanpa sumber') {
            return mb_substr($title, 0, 512);
        }

        $head = trim(mb_substr($title, 0, (int) mb_strrpos($title, ' - ')));

        for ($i = 0; $i < 2; $i++) {
            $cut = mb_strrpos($head, ' - ');

            if ($cut === false) {
                break;
            }

            $tail = trim(mb_substr($head, $cut + 3));

            if (mb_strlen($tail) > 30 || preg_match('/\s/u', $tail) === 1) {
                break;
            }

            $head = trim(mb_substr($head, 0, $cut));
        }

        return mb_substr($head, 0, 512);
    }

    /**
     * What makes two rows the same story.
     *
     * Case, punctuation and runs of space are thrown away before hashing,
     * because the same headline is not always reproduced character for
     * character between mornings.
     */
    public static function fingerprint(string $title): string
    {
        $key = mb_strtolower($title);
        $key = preg_replace('/[^\p{L}\p{N}]+/u', ' ', $key) ?? $key;

        return sha1(trim($key));
    }
}
