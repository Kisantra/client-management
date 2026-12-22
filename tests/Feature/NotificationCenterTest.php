<?php

use App\Models\Content;
use App\Models\Lead;
use App\Models\Task;
use App\Models\User;
use App\Notifications\ContentCommentAdded;
use App\Notifications\ContentStatusChanged;
use App\Notifications\LeadAssigned;
use App\Notifications\LeadStalled;
use App\Notifications\TaskAssigned;
use App\Support\RolePermissions;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Support\Carbon;

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-21 01:00:00 UTC'));
    config(['services.project_management.url' => null]);
    $this->actor = User::factory()->create(['name' => 'Admin', 'access_role' => 'admin']);
    $this->owner = User::factory()->create(['name' => 'Sari', 'access_role' => 'manager']);
    $this->actingAs($this->actor);
    $this->fields = [
        'company' => 'Rimba', 'channel' => 'whatsapp', 'pic' => 'Rini', 'owner' => 'Sari',
        'service' => 'PPh Badan', 'stage' => 'kontak', 'entered_at' => '2026-12-01',
    ];
    $this->task = [
        'title' => 'Konfirmasi pembayaran', 'assigned_to' => $this->owner->id,
        'due_on' => '2026-12-22', 'due_time' => '09:30',
    ];
});

it('notifies only the new lead owner and skips edits, self-assignment and archived leads', function () {
    $this->post(route('leads.store'), $this->fields)->assertSessionHasNoErrors();
    $lead = Lead::sole();
    $notice = $this->owner->notifications()->sole();
    expect($notice->type)->toBe(LeadAssigned::class)
        ->and($notice->data['url'])->toBe('/leads/'.$lead->id)
        ->and($notice->data['body'])->toContain('Rimba');

    $url = route('leads.update', $lead);
    $this->post($url, ['pic' => 'Dewi'] + $this->fields)->assertSessionHasNoErrors();
    $this->post($url, ['owner' => 'Admin'] + $this->fields)->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(1)
        ->and($this->actor->notifications()->count())->toBe(0);
    $this->post($url, $this->fields)->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(2);
    $lead->refresh()->closeWithReason('ditolak', null, null);
    $this->post($url, ['owner' => 'Admin'] + $this->fields)->assertSessionHasNoErrors();
    $this->post($url, $this->fields)->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(2);
});

it('sends task assignments once and opens the assigned item in its current list even beyond page one', function () {
    $this->post(route('tasks.store'), $this->task)->assertSessionHasNoErrors();
    $task = Task::sole();
    $notice = $this->owner->notifications()->sole();
    expect($notice->type)->toBe(TaskAssigned::class)
        ->and($notice->data['body'])->toContain('09:30 WITA')
        ->and($notice->data['url'])->toBe('/tasks?task='.$task->id);

    $url = route('tasks.update', $task);
    $this->patch($url, ['title' => 'Kirim ulang bukti'] + $this->task)->assertSessionHasNoErrors();
    $this->patch($url, ['progress' => 'doing'])->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(1);

    foreach (range(1, 17) as $hour) {
        Task::create(['created_by' => $this->actor->id, 'due_on' => '2026-12-23', 'due_time' => sprintf('%02d:00', $hour)] + $this->task);
    }
    $this->travel(3)->days();
    $this->actingAs($this->owner)->get($notice->data['url'])->assertInertia(fn ($page) => $page
        ->where('agenda.scope', 'mine')->where('agenda.tab', 'late')->where('agenda.kind', 'task')
        ->where('agenda.last', 2)->where('agenda.items.0.id', $task->id)->where('agenda.items.0.title', 'Kirim ulang bukti'));
    $this->patch($url, ['done' => true])->assertSessionHasNoErrors();
    $this->get($notice->data['url'])->assertInertia(fn ($page) => $page->where('agenda.tab', 'done'));
    $this->actingAs($this->actor)->patch($url, ['assigned_to' => $this->actor->id] + $this->task)->assertSessionHasNoErrors();
    $this->actingAs($this->owner)->get($notice->data['url'])->assertOk();
    expect($this->actor->notifications()->count())->toBe(0);
});

it('skips assigning yourself and notifies only the new active assignee when ownership changes', function () {
    $this->post(route('tasks.store'), ['assigned_to' => (string) $this->actor->id] + $this->task)->assertSessionHasNoErrors();
    $this->patch(route('tasks.update', Task::sole()), $this->task)->assertSessionHasNoErrors();
    expect($this->actor->notifications()->count())->toBe(0)
        ->and($this->owner->notifications()->count())->toBe(1);
});

it('alerts once per stalled stage in WITA and excludes current, archived, client and inactive records', function () {
    $lead = Lead::create(['stage_changed_at' => '2026-12-14'] + $this->fields);
    $lead->stageEvents()->create(['stage' => 'kontak', 'entered_at' => '2026-12-14']);
    $old = ['stage_changed_at' => '2026-09-10', 'entered_at' => '2026-09-10'] + $this->fields;
    Lead::create(['stage' => 'client'] + $old);
    Lead::create(['status' => Lead::CLOSED, 'closed_at' => '2026-09-12'] + $old);
    $inactive = User::factory()->create(['is_active' => false]);
    Lead::create(['owner' => $inactive->name] + $old);
    Lead::create(['owner' => 'Belum punya akun'] + $old);
    $this->artisan('leads:remind-stalled')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(0);
    $this->travelTo(Carbon::parse('2026-12-21 16:02:00 UTC'));
    $this->artisan('leads:remind-stalled')->assertSuccessful();
    $this->artisan('leads:remind-stalled')->assertSuccessful();
    expect($this->owner->notifications()->sole()->type)->toBe(LeadStalled::class)
        ->and($inactive->notifications()->count())->toBe(0);

    $lead->update(['stage' => 'konsultasi', 'stage_changed_at' => '2026-12-22']);
    $lead->stageEvents()->create(['stage' => 'konsultasi', 'entered_at' => '2026-12-22']);
    $this->travel(11)->days();
    $this->artisan('leads:remind-stalled')->assertSuccessful();
    expect($this->owner->notifications()->count())->toBe(2);
    $event = collect(app(Schedule::class)->events())->first(fn ($event) => str_contains((string) $event->command, 'leads:remind-stalled'));
    expect($event->expression)->toBe('0 8 * * *')->and($event->timezone)->toBe('Asia/Makassar');
});

it('searches the complete feed by literal text, source and unread status across cursors', function () {
    $this->owner->notify(new ContentStatusChanged('Rani', 9, 'Promo 10%_!', 'Draft', 'Review'));
    $this->actor->notify(new ContentStatusChanged('Rani', 8, 'Promo 10%_!', 'Draft', 'Review'));
    $hit = $this->actor->notifications()->sole();
    $this->travel(3)->minutes();
    foreach (range(1, 16) as $id) {
        $this->actor->notify(new ContentStatusChanged('Dewi', $id, 'Promo 100 hari', 'Draft', 'Review'));
    }
    $this->actor->notify(new ContentCommentAdded('Rani', 8, 'Promo 10%_!', 'Revisi'));
    $filter = ['kind' => 'status', 'unread' => 1];
    $url = fn (array $extra) => route('notifications.feed', $extra + $filter);
    $this->getJson($url(['q' => '10%_!']))->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $hit->id);
    $this->getJson($url(['q' => 'rANI']))->assertOk()->assertJsonCount(1, 'items');
    $cursor = $this->getJson($url(['q' => 'prOMo']))->assertOk()->assertJsonCount(15, 'items')->json('next');
    $this->getJson($url(['q' => 'prOMo', 'cursor' => $cursor]))->assertOk()
        ->assertJsonCount(2, 'items')->assertJsonPath('items.1.id', $hit->id);
    $this->post(route('notifications.read', $hit->id))->assertRedirect();
    $this->getJson($url(['q' => 'rani']))->assertJsonCount(0, 'items');
    $this->delete(route('notifications.unread', $hit->id))->assertRedirect();
    $this->getJson($url(['q' => 'rani']))->assertJsonCount(1, 'items');
    $this->getJson($url(['q' => str_repeat('a', 121), 'kind' => 'invalid']))->assertUnprocessable()->assertJsonValidationErrors(['q', 'kind']);
});

it('marks only displayed ids and leaves foreign and newly arrived notifications alone', function () {
    $this->actor->notify(new ContentCommentAdded('Rani', 2, 'Satu', 'Revisi'));
    $seen = $this->actor->notifications()->sole();
    $this->owner->notify(new ContentCommentAdded('Rani', 2, 'Satu', 'Revisi'));
    $foreign = $this->owner->notifications()->sole();
    $this->actor->notify(new ContentCommentAdded('Rani', 3, 'Dua', 'Terbaru'));
    $this->post(route('notifications.read-all'), ['ids' => []])->assertSessionHasErrors('ids');
    $this->post(route('notifications.read-all'), ['ids' => [$seen->id, $foreign->id]])->assertRedirect();
    expect($seen->refresh()->read_at)->not->toBeNull()
        ->and($foreign->refresh()->read_at)->toBeNull()
        ->and($this->actor->unreadNotifications()->count())->toBe(1);
    $foreign->markAsRead();
    $this->delete(route('notifications.unread', $foreign->id))->assertNotFound();
    expect($foreign->refresh()->read_at)->not->toBeNull();
});

it('allows task-only readers to use the bell without exposing or changing hidden modules', function () {
    $content = Content::create([
        'title' => 'Pribadi', 'channels' => ['instagram'], 'type' => 'carousel',
        'status' => 'draft', 'scheduled_for' => today(), 'status_changed_at' => today(),
    ]);
    $this->owner->notify(new ContentCommentAdded('Dewi', $content->id, 'Pribadi', 'Revisi'));
    $hidden = $this->owner->notifications()->sole();
    $this->patch(route('team.permissions.update', 'manager'), [
        'revision' => 0,
        'permissions' => ['tasks' => 'view'] + array_fill_keys(array_keys(RolePermissions::defaults('manager')), 'off'),
    ])->assertSessionHasNoErrors();
    $this->post(route('leads.store'), $this->fields)->assertSessionHasErrors('owner');
    // Existing work can outlive a role change. Its reminders must still be suppressed.
    Lead::create(['stage_changed_at' => '2026-12-01'] + $this->fields);
    $this->artisan('leads:remind-stalled')->assertSuccessful();
    $this->post(route('tasks.store'), $this->task)->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(2);
    $this->actingAs($this->owner)->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('notifications.unread', 1)->where('notifications.categories', ['task' => 'Tugas'])
        ->where('notifications.items.0.data.kind', 'task'));
    $this->getJson(route('notifications.feed', ['kind' => 'komentar']))->assertUnprocessable();
    $this->getJson(route('notifications.feed', ['q' => 'Pribadi']))->assertOk()->assertJsonCount(0, 'items');
    $this->post(route('notifications.read-comments', $content), ['ids' => [$hidden->id]])->assertForbidden();
    $this->post(route('notifications.read-all'))->assertRedirect();
    expect($hidden->refresh()->read_at)->toBeNull();
    $hidden->markAsRead();
    $this->delete(route('notifications.unread', $hidden->id))->assertNotFound();
});

it('hides deleted client notifications from the bell, search and receipts until restored', function () {
    $this->post(route('leads.store'), ['stage' => 'client'] + $this->fields)->assertSessionHasNoErrors();
    $lead = Lead::sole();
    $notice = $this->owner->notifications()->sole();
    $this->delete(route('clients.destroy'), ['ids' => [$lead->id]])->assertSessionHasNoErrors();
    $this->actingAs($this->owner)->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('notifications.unread', 0)->where('notifications.items', []));
    $this->getJson(route('notifications.feed', ['q' => 'Rimba']))->assertJsonCount(0, 'items');
    $this->post(route('notifications.read', $notice->id))->assertNotFound();
    $this->post(route('notifications.read-all'))->assertRedirect();
    $this->actingAs($this->actor)->post(route('clients.restore', $lead))->assertSessionHasNoErrors();
    $this->actingAs($this->owner)->getJson(route('notifications.feed'))->assertOk()
        ->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $notice->id)->assertJsonPath('items.0.readAt', null);
});

it('does not offer or assign new work to an account that cannot open it', function () {
    $this->owner->forceFill(['access_role' => null])->save();
    $this->get(route('tasks'))->assertInertia(fn ($page) => $page
        ->has('agenda.members', 1)->where('agenda.members.0.id', $this->actor->id)
        ->where('team.1.canOwnLead', false)->where('team.1.assignable', false));
    $this->post(route('tasks.store'), $this->task)->assertSessionHasErrors('assigned_to');
    $this->post(route('leads.store'), $this->fields)->assertSessionHasErrors('owner');
    $this->owner->forceFill(['access_role' => 'staff'])->save();
    $this->post(route('tasks.store'), $this->task)->assertSessionHasNoErrors();
    $this->post(route('leads.store'), $this->fields)->assertSessionHasNoErrors();
    expect($this->owner->notifications()->count())->toBe(2);
});
