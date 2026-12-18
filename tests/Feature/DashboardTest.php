<?php

use App\Models\Content;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Support\Carbon;

test('guests are redirected to the login page', function () {
    $response = $this->get(route('dashboard'));
    $response->assertRedirect(route('login'));
});

test('authenticated users can visit the dashboard', function () {
    $user = User::factory()->create();
    $this->actingAs($user);

    $response = $this->get(route('dashboard'));
    $response->assertOk();
});

it('gives every queued piece an id that opens its own month with the panel out', function () {
    Carbon::setTestNow(Carbon::parse('2026-09-08'));
    $this->actingAs(User::factory()->create());

    $overdue = Content::create([
        'title' => 'Denda telat lapor SPT',
        'channels' => ['tiktok'],
        'pillar' => 'informasi',
        'type' => 'videos',
        'status' => 'review',
        'owner' => 'Andre',
        // Two months behind and still not out: late, so it is queued whatever
        // week it was meant for.
        'scheduled_for' => '2026-07-02',
        'scheduled_time' => '17:00',
        'status_changed_at' => '2026-06-28',
    ]);

    $this->get(route('dashboard', ['scope' => 'team', 'agenda' => 'late']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('agenda.items.0.id', $overdue->id)
            ->where('agenda.items.0.title', 'Denda telat lapor SPT')
            ->where('agenda.items.0.kind', 'content')
            ->where('agenda.items.0.detail', 'Review')
            ->where('agenda.items.0.due', '2026-07-02')
            ->where('agenda.counts.content.today', 0)
            ->where('agenda.counts.content.late', 1)
        );

    $this->get(route('content.show', $overdue))
        ->assertRedirect(route('content', ['bulan' => '2026-07', 'konten' => $overdue->id]));

    $this->get(route('content', ['bulan' => '2026-07', 'konten' => $overdue->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('content')
            ->where('month.key', '2026-07')
            ->where('selected.content.id', $overdue->id)
            ->where('selected.content.title', 'Denda telat lapor SPT')
        );

    Carbon::setTestNow();
});

it('keeps active clients in their own stage and out of the stalled lead count', function () {
    $this->travelTo(Carbon::parse('2026-12-18 05:00:00'));
    $this->actingAs(User::factory()->create());
    foreach (['kontak', 'client'] as $stage) {
        Lead::create([
            'entity' => 'PT', 'company' => "Contoh {$stage}", 'pic' => 'Rani',
            'channel' => 'instagram', 'service' => 'PPN', 'stage' => $stage,
            'entered_at' => '2026-10-01', 'stage_changed_at' => '2026-11-01',
        ]);
    }

    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('summary.stalled.value', 1)
        ->where('summary.stalled.worstStage', 'Kontak')
        ->where('pipeline.1.stalled', 1)
        ->where('pipeline.5.stalled', 0)
        ->where('pipeline.5.count', 1)
        ->where('summary.activeClients.value', 1));
});

it('previews the three longest stalled leads without reducing the total', function () {
    $this->travelTo(Carbon::parse('2026-12-18 05:00:00'));
    $this->actingAs(User::factory()->create());
    foreach ([12, 28, 10, 24, 40] as $days) {
        Lead::create([
            'entity' => 'CV', 'company' => "Usaha {$days}", 'pic' => 'Rani', 'owner' => 'Wulan',
            'channel' => 'instagram', 'service' => 'PPN', 'stage' => 'kontak',
            'entered_at' => '2026-10-01', 'stage_changed_at' => today()->subDays($days),
            'status' => $days === 40 ? Lead::CLOSED : Lead::ACTIVE,
        ]);
    }

    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('summary.stalled.value', 4)
        ->has('summary.stalled.items', 3)
        ->where('summary.stalled.items.0.company', 'CV Usaha 28')
        ->where('summary.stalled.items.0.stageLabel', 'Kontak')
        ->where('summary.stalled.items.0.owner', 'Wulan')
        ->where('summary.stalled.items.0.daysInStage', 28)
        ->where('summary.stalled.items.1.daysInStage', 24)
        ->where('summary.stalled.items.2.daysInStage', 12));
});
