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
    $alerts = $this->manager->notifications()->get()->pluck('data.title', 'data.url');
    expect($this->manager->notifications()->count())->toBe(2)
        ->and($alerts['/leads/'.$this->lead->id])->toBe('Follow-up terlambat 5 hari')
        ->and($alerts['/leads/'.$deferred->id])->toBe('Recovery terlambat 3 hari')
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

it('schedules and reschedules a postponed lead without reopening or replacing the closure', function () {
    $this->lead->closeWithReason('belum_butuh', 'Anggaran baru', null);
    $url = route('leads.closure.revisit', $this->lead);
    $data = ['closed_at' => '2026-12-21', 'previous' => null, 'revisit_on' => '2026-12-23'];
    $this->patch($url, $data)->assertRedirect()->assertSessionHasNoErrors();
    $this->patch($url, ['previous' => '2026-12-23', 'revisit_on' => '2026-12-24'] + $data)->assertSessionHasNoErrors();
    expect($this->lead->refresh()->revisit_on->toDateString())->toBe('2026-12-24')
        ->and($this->lead->closed_at->toDateString())->toBe('2026-12-21')
        ->and($this->lead->closed_note)->toBe('Anggaran baru')
        ->and($this->lead->isClosed())->toBeTrue();

    $this->travel(2)->days();
    expect(Lead::dueForRevisit()->count())->toBe(0);
    $this->travel(1)->day();
    expect(Lead::dueForRevisit()->count())->toBe(1);
    $this->artisan('followups:remind')->assertSuccessful();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->where('data->title', 'Waktunya menghubungi kembali')->count())->toBe(1);
});

it('requires edit access and a matching current closure before changing a revisit date', function () {
    $url = route('leads.closure.revisit', $this->lead);
    $data = ['closed_at' => '2026-12-21', 'previous' => null, 'revisit_on' => '2026-12-23'];
    $this->patch($url, $data)->assertSessionHasErrors('previous');
    $this->lead->closeWithReason('ditolak', null, null);
    $this->patch($url, $data)->assertSessionHasErrors('previous');
    $this->lead->closeWithReason('belum_butuh', null, '2026-12-22');
    $this->patch($url, $data)->assertSessionHasErrors('previous');
    $current = ['previous' => '2026-12-22'] + $data;
    $this->patch($url, ['closed_at' => '2026-12-20'] + $current)->assertSessionHasErrors('previous');
    foreach ([null, '2026-12-20', '2026-12-21', '2026-12-22'] as $date) {
        $this->patch($url, ['revisit_on' => $date] + $current)->assertSessionHasErrors('revisit_on');
    }
    $permissions = ['leads' => 'view'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], ['permissions' => json_encode($permissions)]);
    $this->actingAs(User::factory()->create(['access_role' => 'staff']))->patch($url, $current)->assertForbidden();
    expect($this->lead->refresh()->revisit_on->toDateString())->toBe('2026-12-22');
});

it('reminds once per WITA milestone and removes a contacted revisit from live tasks and escalation', function () {
    $this->lead->closeWithReason('belum_butuh', null, '2026-12-22');
    $disabled = User::factory()->create(['access_role' => 'manager', 'is_active' => false]);
    $run = function () {
        $this->artisan('followups:remind')->assertSuccessful();
        $this->artisan('followups:remind')->assertSuccessful();
    };
    $run();
    expect($this->owner->notifications()->sole()->data['title'])->toBe('Pengingat hubungi kembali');
    $this->get(route('dashboard', ['kind' => 'recovery', 'agenda' => 'upcoming']))->assertInertia(fn ($page) => $page
        ->where('agenda.items.0.leadId', $this->lead->id)->where('agenda.items.0.due', '2026-12-22')
        ->where('recovery.total', 0));
    $this->travelTo(Carbon::parse('2026-12-21 16:00:00 UTC'));
    $run();
    expect($this->owner->notifications()->count())->toBe(2)
        ->and($this->owner->notifications()->where('data->title', 'Waktunya menghubungi kembali')->count())->toBe(1);
    $this->get(route('dashboard', ['kind' => 'recovery']))->assertInertia(fn ($page) => $page
        ->where('recovery.today', 1)->where('recovery.overdue', 0)
        ->where('agenda.counts.recovery.today', 1)->where('agenda.items.0.recovery.eventId', $this->lead->latestRecoveryEvent->id)
        ->where('agenda.items.0.destinations', [])->where('agenda.items.0.editable', false));
    $this->travel(1)->day();
    $run();
    expect($this->manager->notifications()->count())->toBe(0);
    $this->travel(1)->day();
    $run();
    expect($this->manager->notifications()->sole()->data['title'])->toBe('Recovery terlambat 2 hari')
        ->and($disabled->notifications()->count())->toBe(0);
    $this->get(route('tasks', ['kind' => 'recovery', 'view' => 'papan', 'due' => 'late']))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.0.count', 1)->where('agenda.board.columns.0.items.0.destinations', []));
    $this->post(route('leads.closure.contact', $this->lead), [
        'event_id' => $this->lead->latestRecoveryEvent->id, 'via' => 'Telepon',
    ])->assertSessionHasNoErrors();
    $newManager = User::factory()->create(['access_role' => 'manager']);
    $this->travel(1)->day();
    $run();
    expect($newManager->notifications()->count())->toBe(0)
        ->and($this->owner->notifications()->count())->toBe(2);
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.late', 0)->where('followUps.revisits', 0)
        ->where('recovery.overdue', 0)->where('recovery.contacted', 1)
        ->where('recovery.unscheduled', 0)->where('recovery.items.0.priority', 'dihubungi'));
});

it('replaces the old reminder on a date change and sends no alert for the cancelled date', function () {
    $this->lead->closeWithReason('belum_butuh', null, '2026-12-22');
    $this->artisan('followups:remind')->assertSuccessful();
    $this->lead->update(['revisit_on' => '2026-12-25']);
    $this->travel(1)->day();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(1);
    $this->travel(2)->days();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(2)
        ->and($this->manager->notifications()->count())->toBe(0);
    $this->lead->delete();
    $this->travel(4)->days();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->count())->toBe(0);
});

it('requests one follow-up per reopened cycle and hands off to the real task when scheduled', function () {
    $this->item->update(['done' => true]);
    $this->lead->closeWithReason('belum_butuh', null, null);
    $this->delete(route('leads.closure.destroy', $this->lead))->assertSessionHasNoErrors();
    $this->artisan('followups:remind')->assertSuccessful();
    $this->travel(1)->day();
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->sole()->data['title'])->toBe('Jadwalkan follow-up recovery');
    $event = $this->lead->refresh()->latestRecoveryEvent;
    $this->get(route('dashboard', ['kind' => 'recovery']))->assertInertia(fn ($page) => $page
        ->where('agenda.items.0.recovery.priority', 'aktif')->where('agenda.items.0.due', '2026-12-22')
        ->where('agenda.counts.recovery.today', 1)->where('recovery.active', 1));
    $this->post(route('leads.follow-ups.store', $this->lead), [
        'via' => 'Telepon', 'recovery_event_id' => $event->id, 'scheduled_for' => '2026-12-22',
    ])->assertSessionHasNoErrors();
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.today', 0)->where('agenda.counts.followup.today', 1)->where('recovery.total', 0));
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(1);
});

it('shows team totals beyond the top five while preserving agenda ownership and access', function () {
    foreach (range(1, 7) as $day) {
        $lead = $this->lead->replicate()->fill(['company' => "Usaha $day", 'value' => $day * 1_000_000, 'owner' => $day === 1 ? 'Sari' : null]);
        $lead->save();
        $lead->closeWithReason('belum_butuh', null, "2026-12-0$day");
    }
    $this->get(route('dashboard', ['kind' => 'recovery', 'agenda' => 'late']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.late', 1)->where('agenda.items.0.title', 'Usaha 1')
        ->where('recovery.total', 7)->where('recovery.value', 28_000_000)->where('recovery.overdue', 7)
        ->has('recovery.items', 5)->where('recovery.items.0.name', 'Usaha 1')->where('recovery.items.4.name', 'Usaha 5'));
    $this->get(route('dashboard', ['scope' => 'team', 'kind' => 'recovery', 'agenda' => 'late']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.late', 7)->where('agenda.last', 2));
    foreach (['staff', 'manager'] as $role) {
        DB::table('role_permissions')->updateOrInsert(['role' => $role], [
            'permissions' => json_encode(['leads' => 'off'] + RolePermissions::defaults($role)),
        ]);
    }
    $this->get(route('dashboard', ['kind' => 'recovery']))->assertInertia(fn ($page) => $page
        ->where('recovery', null)->where('agenda.kind', 'all')->where('agenda.counts.recovery.late', 0));
    $this->artisan('followups:remind')->assertSuccessful();
    expect($this->manager->notifications()->count())->toBe(0)
        ->and($this->owner->notifications()->count())->toBe(0);
});
