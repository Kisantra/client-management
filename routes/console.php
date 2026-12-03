<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
 | The Berita page shows a rolling week, so it goes stale on its own if nobody
 | refills it. The pipeline finishes writing its sheet in the early morning;
 | this reads it afterwards, before the team opens the app.
 |
 | Inert until something runs the scheduler — `php artisan schedule:work` on
 | this machine, or a cron entry calling `schedule:run` every minute on a
 | server. Overlap is guarded because a slow sheet must not stack up two syncs
 | writing the same rows.
 */
/*
 | The app's own morning edition: Google News searched, then scored and
 | edited by Claude. Six o'clock WITA so it is on the page by seven, when the
 | team opens the app — in WITA, because the app itself runs on UTC.
 |
 | It needs ANTHROPIC_API_KEY; without one it fails, says so in the log, and
 | the page keeps what it had.
 */
Schedule::command('news:collect')
    ->dailyAt('06:00')
    ->timezone(config('news.timezone'))
    ->withoutOverlapping()
    ->onFailure(fn () => logger()->warning('news:collect gagal menyusun berita pagi ini.'));

Schedule::command('news:sync')
    ->dailyAt('08:30')
    ->withoutOverlapping()
    ->onFailure(fn () => logger()->warning('news:sync gagal menarik sheet berita.'));
