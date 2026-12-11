<?php

/*
| The news feed the app gathers for itself: Google News searched for what the
| team writes about, then read by Claude, which scores each story for whether
| it is worth making content from.
|
| `php artisan news:collect` runs it every morning and stores the edition;
| `php artisan news:review` runs the same thing and writes a CSV instead, for
| the team to check Claude's choices against their own judgement.
*/

return [

    /*
    | The searches, in Google News syntax: OR between alternatives, a minus in
    | front of a word that must not appear. "pajak" alone came back half
    | regional vehicle-tax amnesties and council ceremonies, so the broad
    | search leaves those out and the narrower ones go after what a tax firm's
    | audience acts on. One feed answers with at most a hundred stories; a
    | search that fills all hundred is probably missing some, and the review
    | says so.
    */
    'queries' => [
        'pajak -kendaraan -samsat -pemutihan',
        'DJP OR "Ditjen Pajak" OR "Direktorat Jenderal Pajak"',
        'Coretax',
        'SP2DK OR "pemeriksaan pajak" OR "sanksi pajak"',
        'PPh OR PPN OR "pajak penghasilan" OR "pajak pertambahan nilai"',
        'PMK pajak OR "peraturan pajak" OR "aturan pajak"',
        'PTKP OR "insentif pajak" OR "tax amnesty"',
    ],

    'feed' => [
        /* How far back a search reaches. The feed runs daily, and a day is
           what Google News calls `when:1d`. */
        'window' => '1d',
        'language' => 'id',
        'country' => 'ID',
        'timeout' => (int) env('NEWS_FEED_TIMEOUT', 20),
    ],

    'judge' => [
        'model' => env('NEWS_JUDGE_MODEL', 'claude-opus-5-5'),
        /* Scoring headlines is classification, not reasoning at length, so
           the trial starts low. The review is where that gets checked. */
        'effort' => env('NEWS_JUDGE_EFFORT', 'low'),
        /* Stories per request. Small enough that one failed request loses
           little, large enough that the rubric is not re-sent for every few. */
        'batch' => (int) env('NEWS_JUDGE_BATCH', 50),

        /* List prices per million tokens for the model above, used only to
           print what a run cost. Change them with the model. */
        'price' => [
            'input' => 4.00,
            'output' => 20.00,
            'cache_write' => 5.00,
            'cache_read' => 0.20,
        ],
    ],

    /* The score a story needs to be considered at all, the sheet's old bar. */
    'min_score' => (int) env('NEWS_MIN_SCORE', 9),

    /*
    | How many stories one morning shows, at most. Scoring alone left two
    | hundred a day with the same event six times over; the team reads a
    | handful. The editor pass folds each event into one story and keeps the
    | ones that matter, and may keep fewer than this on a quiet day.
    */
    'daily_limit' => (int) env('NEWS_DAILY_LIMIT', 10),

    /* The editor reads at most this many of the day's high scorers. */
    'shortlist' => 60,

    /* Headlines shown over this many days are handed to the editor, so an
       event already on the page does not come back without news of its own. */
    'recent_days' => 3,

    /* The team works in WITA and opens the app at seven; every time shown to
       them, and every schedule, is in this zone rather than the app's UTC. */
    'timezone' => 'Asia/Makassar',

];
