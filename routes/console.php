<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

if (config('news.scheduled')) {
    // Store the edition before writing its brief, even on a slow news morning.
    Schedule::command('news:collect --brief')
        ->dailyAt('06:00')
        ->timezone(config('news.timezone'))
        ->withoutOverlapping()
        ->onFailure(fn () => logger()->warning('Gagal menyusun berita atau brief pagi ini.'));

    // The legacy archive is independent of the daily OpenAI run.
    Schedule::command('news:sync')
        ->dailyAt('08:30')
        ->withoutOverlapping()
        ->onFailure(fn () => logger()->warning('news:sync gagal menarik sheet berita.'));
}

// Catch follow-ups booked after the morning run, once per recipient and milestone.
Schedule::command('followups:remind')
    ->cron('0 7-23 * * *')
    ->timezone('Asia/Makassar')->withoutOverlapping(30);

Schedule::command('leads:remind-stalled')
    ->dailyAt('08:00')->timezone('Asia/Makassar')->withoutOverlapping(30);
