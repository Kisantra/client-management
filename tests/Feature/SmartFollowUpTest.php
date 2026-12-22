<?php

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\User;
use App\Notifications\ContentStatusChanged;
use App\Notifications\FollowUpReminder;
use App\Support\RolePermissions;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-20 23:00:00 UTC')); // 21 Dec, 07:00 WITA
    $this->owner = User::factory()->create(['name' => 'Sari']);
    $this->manager = User::factory()->create(['access_role' => 'manager']);
    $this->actingAs($this->owner);
    $this->lead = Lead::create([
        'company' => 'Sejahtera', 'pic' => 'Tina', 'owner' => 'Sari',
        'service' => 'Pajak', 'stage' => 'kontak', 'channel' => 'whatsapp',
        'entered_at' => '2026-12-10', 'stage_changed_at' => '2026-12-12',
        'last_contact_at' => '2026-12-15',
    ]);
    $this->item = $this->lead->followUps()->create(['via' => 'WhatsApp', 'scheduled_for' => '2026-12-21', 'note' => 'Konfirmasi']);
    $this->url = route('leads.follow-ups.update', [$this->lead, $this->item]);
    $this->schedule = [
        'done' => true, 'outcome' => 'tidak_ada_jawaban', 'result_note' => 'Belum dibalas.',
        'action' => 'schedule', 'next_on' => '2026-12-23', 'next_via' => 'Telepon',
    ];
});

it('records an unanswered attempt without changing contact and schedules one new task atomically', function () {
    $this->patch($this->url, $this->schedule)->assertSessionHasNoErrors();
    expect($this->item->refresh()->done)->toBeTrue()
        ->and($this->item->outcome)->toBe('tidak_ada_jawaban')
        ->and($this->item->completed_by)->toBe('Sari')
        ->and($this->lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-15');
    $this->get(route('leads.show', $this->lead))->assertInertia(fn ($page) => $page
        ->where('followUps.0.completedOn', '2026-12-21')
        ->where('followUps.0.outcome', 'Tidak ada jawaban')
        ->where('followUps.0.resultNote', 'Belum dibalas.')
        ->where('followUps.1.at', '2026-12-23')
        ->where('followUps.1.via', 'Telepon'));
    $this->get(route('tasks'))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.2.items.0.outcome', 'Tidak ada jawaban')
        ->where('agenda.counts.followup.upcoming', 1));
    $this->patch($this->url, $this->schedule)->assertSessionHasErrors('outcome');
    expect(LeadFollowUp::count())->toBe(2);
});

it('can finish a successful conversation without scheduling or changing the stage', function () {
    $this->patch($this->url, ['progress' => 'done', 'outcome' => 'tertarik', 'action' => 'finish'])->assertSessionHasNoErrors();
    expect($this->lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-21')
        ->and($this->lead->stage)->toBe('kontak');
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('followUpPlan.outcomes.tidak_ada_jawaban.days', 2)
        ->where('followUpPlan.followUpVia.0', 'WhatsApp')
        ->where('followUpPlan.today', '2026-12-21')
        ->where('followUps.unscheduled', 1)->where('followUps.today', 0));
    $this->patch($this->url, ['done' => false])->assertSessionHasNoErrors();
    expect($this->item->refresh()->done)->toBeFalse()->and($this->item->completed_at)->toBeNull()
        ->and($this->lead->notes()->sole()->body)->toContain('Tertarik');
});

it('rolls back the result and last contact when the proposed follow-up duplicates a pending one', function () {
    $this->lead->followUps()->create(['via' => 'Telepon', 'scheduled_for' => '2026-12-23']);
    $this->patch($this->url, ['outcome' => 'tertarik'] + $this->schedule)->assertSessionHasErrors('next_on');
    expect($this->item->refresh()->done)->toBeFalse()
        ->and($this->lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-15');
});

it('rejects invalid results and unsafe combinations', function (array $change, string $error) {
    $this->patch($this->url, $change + $this->schedule)->assertSessionHasErrors($error);
    expect($this->item->refresh()->done)->toBeFalse()->and(LeadFollowUp::count())->toBe(1);
})->with([
    [['next_on' => '2026-12-20'], 'next_on'],
    [['next_via' => 'Unknown'], 'next_via'],
    [['outcome' => 'fake'], 'outcome'],
    [['done' => false], 'outcome'],
    [['action' => 'close'], 'action'],
    [['revisit_on' => '2027-03-16'], 'revisit_on'],
]);

it('surfaces due archived leads without automatically reopening them', function () {
    $this->patch($this->url, [
        'done' => true, 'outcome' => 'belum_butuh', 'result_note' => 'Tunggu anggaran',
        'action' => 'close', 'revisit_on' => '2026-12-23',
    ])->assertSessionHasNoErrors();
    expect($this->lead->refresh()->closed_reason)->toBe('belum_butuh')
        ->and($this->lead->closed_note)->toBe('Tunggu anggaran');
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('followUps.revisits', 0));
    $this->travel(2)->days();
    $this->artisan('followups:remind')->assertSuccessful();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(1)
        ->and($this->lead->refresh()->isClosed())->toBeTrue();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('followUps.revisits', 1));
    $this->get(route('leads.archive', ['kembali' => 'jatuh-tempo']))->assertInertia(fn ($page) => $page
        ->where('rows.0.revisitOn', '2026-12-23'));
    $this->delete(route('leads.closure.destroy', $this->lead))->assertSessionHasNoErrors();
    expect($this->lead->refresh()->revisit_on)->toBeNull();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('followUps.revisits', 0));
});

it('limits a return date to postponed leads and blocks updates once closed', function () {
    $url = route('leads.closure.store', $this->lead);
    $this->post($url, ['reason' => 'ditolak', 'revisit_on' => '2026-12-23'])->assertSessionHasErrors('revisit_on');
    $this->post($url, ['reason' => 'belum_butuh', 'revisit_on' => '2026-12-21'])->assertSessionHasErrors('revisit_on');
    $this->post($url, ['reason' => 'belum_butuh', 'revisit_on' => '2026-12-23'])->assertSessionHasNoErrors();
    $this->patch($this->url, $this->schedule)->assertSessionHasErrors('outcome');
    $this->patch($this->url, ['done' => true])->assertStatus(409);
    expect($this->item->refresh()->done)->toBeFalse();
});

it('counts unscheduled pipeline leads across owners and periods and respects the listing filters', function () {
    $this->lead->replicate()->fill(['company' => 'Lama', 'owner' => null, 'entered_at' => '2026-04-01'])->save();
    $this->lead->replicate()->fill(['company' => 'Client', 'stage' => 'client'])->save();
    $this->lead->replicate()->fill(['company' => 'Arsip', 'status' => Lead::CLOSED])->save();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page->where('followUps.unscheduled', 1));
    $filters = ['status' => 'tanpa-follow-up', 'periode' => 'semua', 'pj' => 'semua'];
    $this->get(route('leads', $filters))->assertInertia(fn ($page) => $page
        ->where('rows.total', 1)->where('rows.data.0.company', 'Lama'));
    $this->get(route('leads', ['view' => 'papan'] + $filters))->assertInertia(fn ($page) => $page->where('totals.count', 1));
});

it('notifies the owner one day before and managers only after two overdue days in WITA, once each', function () {
    $other = User::factory()->create(['access_role' => 'direktur']);
    $disabled = User::factory()->create(['access_role' => 'manager', 'is_active' => false]);
    $this->item->update(['scheduled_for' => '2026-12-22']);
    $this->lead->followUps()->create(['via' => 'Email', 'scheduled_for' => '2026-12-22', 'done' => true]);
    $this->artisan('followups:remind')->assertSuccessful();
    $this->artisan('followups:remind')->assertSuccessful();
    $reminder = $this->owner->notifications()->sole();
    expect($reminder->type)->toBe(FollowUpReminder::class)
        ->and($reminder->data['url'])->toBe('/leads/'.$this->lead->id);
    foreach ([1, 2] as $day) {
        $this->travel(1)->day();
        $this->artisan('followups:remind')->assertSuccessful();
        expect($this->manager->notifications()->count())->toBe(0);
    }
    $this->travel(1)->day();
    $this->artisan('followups:remind')->assertSuccessful();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->sole()->data['title'])->toContain('2 hari')
        ->and($this->owner->notifications()->count())->toBe(1)
        ->and($other->notifications()->count())->toBe(0)
        ->and($disabled->notifications()->count())->toBe(0);
});

it('isolates lead and content announcements on the bell and all read endpoints', function () {
    $this->owner->notify(new ContentStatusChanged('Sari', 2, 'Internal', 'Draft', 'Review'));
    $contentNotice = $this->owner->notifications()->sole();
    $this->item->update(['scheduled_for' => '2026-12-22']);
    $permissions = ['content' => 'off', 'reports' => 'off'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], ['permissions' => json_encode($permissions)]);
    $this->artisan('followups:remind')->assertSuccessful();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('notifications.unread', 1)->where('notifications.items.0.data.kind', 'followup'));
    $this->getJson(route('notifications.feed'))->assertOk()->assertJsonCount(1, 'items');
    $this->post(route('notifications.read', $contentNotice->id))->assertNotFound();
    $this->post(route('notifications.read-all'))->assertRedirect();
    expect($contentNotice->refresh()->read_at)->toBeNull();
    $permissions = ['leads' => 'off', 'letters' => 'off', 'reports' => 'off'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->where('role', 'staff')->update(['permissions' => json_encode($permissions)]);
    $this->getJson(route('notifications.feed'))->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.data.kind', 'status');
});

it('keeps closed leads and restricted roles out of the reminder run', function () {
    $this->item->update(['scheduled_for' => '2026-12-22']);
    $this->lead->followUps()->create(['via' => 'Email', 'scheduled_for' => '2026-12-19']);
    $this->lead->closeWithReason('ditolak', null, null);
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->count())->toBe(0)
        ->and($this->owner->notifications()->count())->toBe(0);

    $this->lead->update(['status' => Lead::ACTIVE, 'closed_reason' => null, 'closed_at' => null]);
    foreach (['staff', 'manager'] as $role) {
        $permissions = ['leads' => 'off'] + RolePermissions::defaults($role);
        DB::table('role_permissions')->updateOrInsert(['role' => $role], ['permissions' => json_encode($permissions)]);
    }
    $this->get(route('dashboard'))->assertOk();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->count())->toBe(0)
        ->and($this->owner->notifications()->count())->toBe(0);
});

it('schedules the reminder command in the same timezone as the agenda', function () {
    $this->artisan('schedule:list')->assertSuccessful();
    $event = collect(app(Schedule::class)->events())
        ->first(fn ($event) => str_contains((string) $event->command, 'followups:remind'));
    expect($event->timezone)->toBe('Asia/Makassar')
        ->and($event->expression)->toBe('0 7-23 * * *')
        ->and($event->withoutOverlapping)->toBeTrue();
});

it('keeps the save form, stage history and listing on the WITA calendar at a month boundary', function () {
    $this->travelTo(Carbon::parse('2026-12-31 16:04:00 UTC'));
    $fields = [
        'company' => 'Mentari', 'pic' => 'Rio', 'service' => 'PPN', 'channel' => 'web',
        'stage' => 'lead', 'entered_at' => '2027-01-01', 'owner' => $this->owner->name,
    ];
    $this->post(route('leads.store'), ['entered_at' => '2027-01-02'] + $fields)->assertSessionHasErrors('entered_at');
    $this->post(route('leads.store'), $fields)->assertSessionHasNoErrors();
    $lead = Lead::whereCompany('Mentari')->sole();
    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak'])->assertSessionHasNoErrors();
    $this->get(route('leads'))->assertInertia(fn ($p) => $p
        ->where('period.from', '2027-01-01')->where('rows.total', 1));
    expect($lead->refresh()->stage_changed_at->toDateString())->toBe('2027-01-01')
        ->and($lead->stageEvents->last()->entered_at->toDateString())->toBe('2027-01-01');
    $lead->closeWithReason('belum_butuh', null, null);
    $this->delete(route('leads.closure.destroy', $lead))->assertSessionHasNoErrors();
    expect($lead->refresh()->stage_changed_at->toDateString())->toBe('2027-01-01');
});

it('rejects the same pending date and channel from the manual form while allowing another channel', function () {
    $url = route('leads.follow-ups.store', $this->lead);
    $data = ['scheduled_for' => '2026-12-23', 'via' => 'Telepon'];
    $this->post($url, $data)->assertSessionHasNoErrors();
    $this->post($url, $data)->assertSessionHasErrors('scheduled_for');
    $this->post($url, ['via' => 'Email'] + $data)->assertSessionHasNoErrors();
    expect($this->lead->followUps()->whereDate('scheduled_for', '2026-12-23')->count())->toBe(2);
});

it('catches up missed escalations and revisits only once after scheduler downtime', function () {
    $deferred = $this->lead->replicate()->fill(['company' => 'Nusa']);
    $deferred->save();
    $deferred->closeWithReason('belum_butuh', null, '2026-12-23');
    $this->travel(5)->days();
    $this->artisan('followups:remind')->assertSuccessful();
    $this->travel(1)->day();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->sole()->data['title'])->toContain('5 hari')
        ->and($this->owner->notifications()->sole()->data['url'])->toBe('/leads/'.$deferred->id);
});

it('rejects stale stage and closure requests after another teammate closes the lead', function () {
    $stale = $this->lead->fresh();
    Route::bind('lead', fn () => $stale);
    $this->lead->closeWithReason('belum_butuh', 'Januari', '2027-01-12');

    $this->post(route('leads.stage.store', $stale), ['stage' => 'konsultasi'])->assertSessionHasErrors('stage');
    $this->post(route('leads.closure.store', $stale), ['reason' => 'ditolak'])->assertSessionHasErrors('reason');

    expect($this->lead->refresh()->stage)->toBe('kontak')
        ->and($this->lead->closed_reason)->toBe('belum_butuh')
        ->and($this->lead->revisit_on->toDateString())->toBe('2027-01-12')
        ->and($this->lead->stageEvents()->count())->toBe(0);
});
