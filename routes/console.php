<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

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

// Catch follow-ups booked after the morning run, once per recipient and milestone.
Schedule::command('followups:remind')
    ->hourly()->between('07:00', '23:00')
    ->timezone('Asia/Makassar')->withoutOverlapping();
