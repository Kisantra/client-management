<?php

use App\Models\Content;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    Carbon::setTestNow('2026-09-09 09:00:00');
    $this->manager = User::factory()->create(['access_role' => 'manager']);
    $this->actingAs($this->manager);
    $this->url = route('report.targets');
    $this->goals = [
        'month' => '2026-09', 'revision' => 0,
        'leads' => 100, 'signed' => 25, 'conversion' => 21.75,
        'value' => 500_000_000, 'published' => 60, 'on_time' => 95,
    ];
});

afterEach(fn () => Carbon::setTestNow());

it('keeps team goals per month and clears individual goals without affecting the report totals', function () {
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('targets.canEdit', true)->where('targets.month', '2026-09')
        ->where('targets.months', [])->where('targets.eligible', true)
        ->where('targets.chart', []));
    $this->from(route('report'))->put($this->url, $this->goals)->assertRedirect(route('report'))->assertSessionHasNoErrors();
    $this->put($this->url, ['month' => '2026-10', 'leads' => 200] + $this->goals)->assertSessionHasNoErrors();

    $this->actingAs(User::factory()->create(['access_role' => 'direktur']))
        ->put($this->url, ['revision' => 1, 'signed' => null] + $this->goals)->assertSessionHasNoErrors();
    $this->get(route('report'))->assertInertia(fn ($page) => $page
        ->where('targets.months.2026-09.revision', 2)
        ->where('targets.months.2026-09.signed', null)
        ->where('targets.months.2026-09.conversion', 21.75)
        ->where('targets.months.2026-09.value', 500_000_000)
        ->where('targets.months.2026-10.leads', 200)
        ->missing('targets.chart.signed')
        ->has('targets.chart.leads.target', 30)
        ->has('targets.chart.leads.current', 9)
        ->where('targets.chart.leads.target.8', 30)
        ->where('targets.chart.leads.target.29', 100)
        ->where('targets.chart.conversion.current.8', null)
        ->where('targets.chart.conversion.target.0', 21.75)
        ->where('summary.0.value', 0)->where('summary.2.value', null));
    $this->get(route('report', ['jenis' => 'konten']))->assertInertia(fn ($page) => $page
        ->where('targets.months.2026-09.published', 60)
        ->where('targets.timeliness.rate', null));
    $this->get(route('report', ['periode' => 'bulan', 'pada' => '2026-10-01']))->assertInertia(fn ($page) => $page
        ->where('targets.month', '2026-10')->where('targets.eligible', true)
        ->where('targets.chart.leads.current', [])->has('targets.chart.leads.target', 31));
});

it('does not measure a partial week or a range across months against a monthly goal', function () {
    $this->put($this->url, $this->goals)->assertSessionHasNoErrors();
    foreach ([['2026-09-03', '2026-09-09'], ['2026-08-01', '2026-09-09'], ['2025-09-01', '2026-09-09']] as [$from, $to]) {
        $this->get(route('report', ['dari' => $from, 'sampai' => $to]))->assertInertia(fn ($page) => $page
            ->where('targets.eligible', false)->where('targets.chart', []));
    }
});

it('prevents simultaneous creates and stale edits from silently overwriting a target', function () {
    $this->put($this->url, $this->goals)->assertSessionHasNoErrors();
    $this->put($this->url, ['leads' => 999] + $this->goals)->assertSessionHasErrors('revision');
    $this->put($this->url, ['revision' => 1, 'leads' => 80] + $this->goals)->assertSessionHasNoErrors();
    $this->put($this->url, ['revision' => 1] + $this->goals)->assertSessionHasErrors('revision');
    $this->assertDatabaseCount('report_targets', 1);
    $this->assertDatabaseHas('report_targets', ['revision' => 2, 'leads' => 80]);
});

it('requires valid calendar months, whole positive counts and rupiah, and bounded percentages', function () {
    $bad = [
        'month' => '2026-13', 'leads' => -1, 'value' => 2.5,
        'published' => 0, 'signed' => 0.75, 'conversion' => 101, 'on_time' => 33.333,
    ];
    $this->put($this->url, $bad + $this->goals)->assertSessionHasErrors(array_keys($bad));
    $this->put($this->url, ['conversion' => 0, 'on_time' => -1] + $this->goals)->assertSessionHasErrors([
        'conversion' => 'Masukkan 0,01 sampai 100 dengan maksimal dua desimal.',
        'on_time' => 'Masukkan 0,01 sampai 100 dengan maksimal dua desimal.',
    ]);
    $this->assertDatabaseCount('report_targets', 0);
    $this->put($this->url, ['conversion' => '0.01', 'on_time' => '100.00'] + $this->goals)->assertSessionHasNoErrors();
});

it('reserves writes for managers, directors and admins with permission to manage reports', function () {
    $this->actingAs(User::factory()->create(['access_role' => 'admin']))->put($this->url, $this->goals)->assertSessionHasNoErrors();
    $this->put($this->url, ['month' => '2026-10'] + $this->goals)->assertSessionHasNoErrors();
    $this->actingAs(User::factory()->create(['access_role' => 'staff']))->get(route('report'))
        ->assertInertia(fn ($page) => $page->where('targets.canEdit', false)
            ->where('targets.months.2026-09.leads', 100)->missing('targets.months.2026-10'));
    $this->put($this->url, $this->goals)->assertForbidden();
    DB::table('role_permissions')->where('role', 'manager')->update([
        'permissions' => json_encode(['reports' => 'view'] + RolePermissions::defaults('manager')),
    ]);
    $this->actingAs($this->manager)->put($this->url, $this->goals)->assertForbidden();
    $this->actingAs(User::factory()->create(['access_role' => null]))->put($this->url, $this->goals)->assertForbidden();
});

it('scores each content item once, excluding open deadlines and unverified publication dates', function () {
    $this->put($this->url, $this->goals)->assertSessionHasNoErrors();
    foreach ([
        ['2026-09-01', 'published', '2026-08-31'],
        ['2026-09-02', 'published', '2026-09-02'],
        ['2026-09-03', 'published', '2026-09-04'],
        ['2026-09-05', 'review', null],
        ['2026-09-06', 'published', null],
        ['2026-09-09', 'review', null],
        ['2026-09-10', 'draft', null],
        ['2026-08-25', 'published', '2026-08-25'],
    ] as [$scheduled, $status, $published]) {
        Content::create([
            'title' => 'Jadwal '.$scheduled, 'channels' => ['instagram', 'linkedin'],
            'pillar' => 'informasi', 'type' => 'carousel', 'owner' => 'Sari',
            'scheduled_for' => $scheduled, 'status' => $status, 'published_at' => $published,
            'status_changed_at' => $scheduled,
        ]);
    }
    $this->get(route('report', ['jenis' => 'konten', 'periode' => 'bulan']))->assertInertia(fn ($page) => $page
        ->where('summary.1.value', 4)
        ->where('targets.chart.published.current.8', 4)
        ->where('targets.chart.published.target.8', 18)
        ->where('targets.chart.on_time.current.2', 66.67)
        ->where('targets.chart.on_time.current.8', 50)
        ->where('targets.chart.on_time.target.8', 95)
        ->where('targets.chart.on_time.previous.24', 100)
        ->has('targets.chart.on_time.current', 9)
        ->missing('targets.chart.leads')
        ->where('targets.timeliness.onTime', 2)->where('targets.timeliness.assessed', 4)
        ->where('targets.timeliness.rate', 50));
});
