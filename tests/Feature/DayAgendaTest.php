<?php

use App\Models\Content;
use App\Models\Lead;
use App\Models\Task;
use App\Models\User;
use Illuminate\Support\Carbon;

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-14 17:00:00 UTC')); // 01.00 WITA, 15 December.
    $this->member = User::factory()->create(['name' => 'Rani']);
    $this->other = User::factory()->create(['name' => 'Aditya']);
    $this->actingAs($this->member);
});

it('combines the three sources by local deadline without counting cancelled work', function () {
    $post = Content::create([
        'title' => 'Insentif pajak', 'channels' => ['instagram'], 'type' => 'videos',
        'status' => 'review', 'owner' => 'Rani', 'scheduled_time' => '15:00',
        'scheduled_for' => '2026-12-15', 'status_changed_at' => '2026-12-12',
    ]);
    $lead = Lead::create([
        'entity' => 'PT', 'company' => 'Contoh', 'pic' => 'Nita', 'owner' => 'Aditya',
        'service' => 'PPN', 'stage' => 'kontak', 'channel' => 'whatsapp',
        'entered_at' => '2026-12-12', 'stage_changed_at' => '2026-12-12',
    ]);
    $followUp = $lead->followUps()->create([
        'scheduled_for' => '2026-12-15', 'via' => 'WhatsApp', 'note' => 'Tanyakan jadwal',
    ]);
    Task::create(['title' => 'Brief pagi', 'assigned_to' => $this->member->id, 'due_on' => '2026-12-15', 'due_time' => '08:00']);
    Task::create(['title' => 'Tertunda', 'assigned_to' => $this->other->id, 'due_on' => '2026-12-14']);
    Task::create(['title' => 'Besok', 'assigned_to' => $this->member->id, 'due_on' => '2026-12-16']);

    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.scope', 'mine')
        ->where('agenda.counts.all.today', 2)
        ->where('agenda.counts.all.late', 0)
        ->where('agenda.counts.followup.today', 0)
        ->where('followUps.today', 1)
        ->has('agenda.items', 2));

    $this->get(route('dashboard', ['scope' => 'team']))->assertInertia(fn ($page) => $page
        ->where('agenda.today', '2026-12-15')
        ->where('followUps.today', 1)
        ->where('agenda.hour', 1)
        ->where('agenda.scope', 'team')
        ->where('agenda.counts.all.today', 3)
        ->where('agenda.counts.all.late', 1)
        ->where('agenda.counts.all.upcoming', 1)
        ->where('agenda.items.0.title', 'Brief pagi')
        ->where('agenda.items.1.id', $post->id)
        ->where('agenda.items.1.kind', 'content')
        ->where('agenda.items.1.channels.0', 'instagram')
        ->where('agenda.items.2.title', 'PT Contoh')
        ->where('agenda.items.2.leadId', $lead->id)
        ->where('agenda.items.2.id', $followUp->id));

    $this->get(route('dashboard', ['scope' => 'mine']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.all.today', 2)->where('agenda.counts.all.late', 0)
        ->has('agenda.items', 2));

    $this->patch(route('leads.follow-ups.update', [$lead, $followUp]), ['done' => true])->assertRedirect();
    expect($lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-15');
    $this->get(route('dashboard', ['scope' => 'team', 'kind' => 'followup', 'agenda' => 'done']))->assertInertia(fn ($page) => $page
        ->where('agenda.items.0.id', $followUp->id)->where('agenda.counts.all.finished', 1)
        ->where('followUps.today', 0));

    $lead->update(['status' => Lead::CLOSED]);
    $post->update(['status' => 'published', 'published_at' => '2026-12-15']);
    $this->get(route('tasks', ['kind' => 'content']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.all.today', 2)
        ->where('agenda.counts.all.finished', 1)
        ->where('agenda.counts.followup.today', 0)
        ->where('agenda.items.0.done', true)
        ->has('agenda.items', 1));
});

it('lets a creator and assignee manage a task and only the creator remove it', function () {
    $data = ['title' => 'Cek materi', 'due_on' => '2026-12-15', 'due_time' => '11:30', 'assigned_to' => $this->other->id];
    $this->from(route('dashboard'))->post(route('tasks.store'), $data)->assertRedirect(route('dashboard'));
    $task = Task::sole();
    expect($task->created_by)->toBe($this->member->id);
    $this->patch(route('tasks.update', $task), ['title' => 'Cek revisi'] + $data)->assertSessionHasNoErrors();
    expect($task->refresh()->title)->toBe('Cek revisi');

    $this->actingAs(User::factory()->create())->patch(route('tasks.update', $task), ['done' => true])->assertForbidden();
    $this->actingAs($this->other)->patch(route('tasks.update', $task), ['done' => true])->assertRedirect();
    $this->get(route('dashboard', ['scope' => 'mine', 'agenda' => 'done']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.task.finished', 1)
        ->where('agenda.items.0.done', true)
        ->where('agenda.items.0.deletable', false));
    $this->patch(route('tasks.update', $task), ['done' => false])->assertRedirect();
    expect($task->refresh()->completed_at)->toBeNull();
    $this->delete(route('tasks.destroy', $task))->assertForbidden();
    $this->actingAs($this->member)->delete(route('tasks.destroy', $task))->assertRedirect();
    expect(Task::count())->toBe(0);
});

it('validates deadlines and keeps counts independent of the dashboard page', function () {
    $this->post(route('tasks.store'), ['due_on' => 'invalid', 'due_time' => '28:00'])
        ->assertSessionHasErrors(['title', 'assigned_to', 'due_on', 'due_time']);
    foreach (range(1, 6) as $i) {
        Task::create(['title' => "Tugas $i", 'due_on' => '2026-12-15']);
    }
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.scope', 'mine')->where('agenda.counts.all.today', 0)->has('agenda.items', 0));

    $this->get(route('dashboard', ['scope' => 'team', 'agendaPage' => 2]))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.all.today', 6)->where('agenda.page', 2)
        ->where('agenda.last', 2)->has('agenda.items', 1));
});

it('shows the three progress columns without duplicating completed work and respects board filters', function () {
    foreach (['draft', 'review', 'approved', 'published'] as $status) {
        $post = Content::create([
            'title' => 'Konten '.$status, 'channels' => ['instagram'], 'type' => 'videos',
            'owner' => 'Rani', 'scheduled_for' => '2026-12-15', 'status' => $status,
            'status_changed_at' => '2026-12-14',
        ]);
        if ($status === 'draft') {
            $post->links()->create(['channel' => 'instagram', 'url' => 'https://example.org/post']);
        }
    }
    Task::create(['title' => 'Terlambat', 'assigned_to' => $this->other->id, 'due_on' => '2026-12-14']);
    Task::create(['title' => 'Besok', 'assigned_to' => $this->member->id, 'due_on' => '2026-12-16', 'started_at' => now()]);

    $this->get(route('tasks'))->assertInertia(fn ($page) => $page
        ->where('agenda.scope', 'team')
        ->has('agenda.board.columns', 3)
        ->where('agenda.board.columns.0.key', 'todo')->where('agenda.board.columns.0.count', 2)
        ->where('agenda.board.columns.0.items.0.title', 'Konten draft')
        ->where('agenda.board.columns.0.items.0.links.instagram', 'https://example.org/post')
        ->where('agenda.board.columns.1.key', 'doing')->where('agenda.board.columns.1.count', 3)
        ->where('agenda.board.columns.2.key', 'done')->where('agenda.board.columns.2.count', 1)
        ->where('agenda.board.columns.2.items.0.title', 'Konten published')
        ->where('agenda.counts.all.finished', 1));

    $this->get(route('tasks', ['scope' => 'mine', 'kind' => 'task', 'due' => 'upcoming']))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.0.count', 0)
        ->where('agenda.board.columns.1.count', 1)
        ->where('agenda.board.columns.1.items.0.title', 'Besok')
        ->where('agenda.board.columns.2.count', 0));

    $this->get(route('tasks', ['due' => 'late']))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.0.count', 1)
        ->where('agenda.board.columns.1.count', 0)
        ->where('agenda.board.columns.2.count', 0));

    $this->get(route('tasks', ['agenda' => 'late']))->assertInertia(fn ($page) => $page
        ->where('agenda.board', null)->where('agenda.items.0.title', 'Terlambat'));
});

it('keeps a manual task in sync across the board and list and enforces its permissions', function () {
    $task = Task::create([
        'title' => 'Presentasi', 'assigned_to' => $this->member->id, 'created_by' => $this->other->id, 'due_on' => '2026-12-15',
    ]);
    $url = route('tasks.update', $task);
    $this->patch($url, ['progress' => 'other'])->assertSessionHasErrors('progress');
    $this->patch($url, ['progress' => 'doing'])->assertSessionHasNoErrors();
    expect($task->refresh()->started_at)->not->toBeNull()->and($task->completed_at)->toBeNull();
    $this->get(route('tasks', ['view' => 'daftar']))->assertInertia(fn ($page) => $page
        ->where('agenda.board', null)->where('agenda.items.0.inProgress', true));

    $this->patch($url, ['progress' => 'done'])->assertSessionHasNoErrors();
    $this->get(route('tasks', ['due' => 'today']))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.task.finished', 1)
        ->where('agenda.board.columns.1.count', 0)
        ->where('agenda.board.columns.2.items.0.done', true));
    $this->patch($url, ['done' => false])->assertRedirect();
    $this->get(route('tasks'))->assertInertia(fn ($page) => $page->where('agenda.board.columns.1.items.0.inProgress', true));
    $this->actingAs($this->other)->patch($url, ['progress' => 'todo'])->assertSessionHasNoErrors();
    expect($task->refresh()->started_at)->toBeNull()->and($task->completed_at)->toBeNull();
    $this->actingAs(User::factory()->create())->patch($url, ['progress' => 'doing'])->assertForbidden();
});

it('only records contact on completion of a due follow-up and keeps its lead unchanged while working', function () {
    $lead = Lead::create([
        'entity' => 'PT', 'company' => 'Contoh', 'pic' => 'Nita', 'owner' => 'Rani',
        'service' => 'PPN', 'stage' => 'kontak', 'channel' => 'whatsapp',
        'entered_at' => '2026-12-12', 'stage_changed_at' => '2026-12-12',
    ]);
    $follow = $lead->followUps()->create([
        'scheduled_for' => '2026-12-15', 'via' => 'WhatsApp', 'note' => 'Tanyakan jadwal',
    ]);
    $url = route('leads.follow-ups.update', [$lead, $follow]);
    $this->patch($url, ['progress' => 'doing'])->assertSessionHasNoErrors();
    expect($lead->refresh()->last_contact_at)->toBeNull();
    $this->get(route('tasks', ['scope' => 'mine']))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.1.items.0.kind', 'followup')
        ->where('agenda.board.columns.1.items.0.leadId', $lead->id));
    $this->patch($url, ['progress' => 'done'])->assertSessionHasNoErrors();
    expect($lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-15')
        ->and($lead->stage)->toBe('kontak')->and($follow->refresh()->done)->toBeTrue();
    $this->patch($url, ['progress' => 'todo'])->assertSessionHasNoErrors();
    expect($follow->refresh()->started_at)->toBeNull()->and($follow->done)->toBeFalse();
    $lead->update(['status' => Lead::CLOSED]);
    $this->patch($url, ['progress' => 'doing'])->assertStatus(409);
});

it('paginates each column independently and clamps stale pages', function () {
    foreach (range(1, 10) as $n) {
        Task::create(['title' => "Tugas $n", 'due_on' => '2026-12-15']);
        Task::create(['title' => "Proses $n", 'due_on' => '2026-12-15', 'started_at' => now()]);
    }
    $this->get(route('tasks', ['todoPage' => 200, 'doingPage' => -1]))->assertInertia(fn ($page) => $page
        ->where('agenda.board.columns.0.page', 2)
        ->where('agenda.board.columns.0.count', 10)
        ->has('agenda.board.columns.0.items', 2)
        ->where('agenda.board.columns.1.page', 1)
        ->has('agenda.board.columns.1.items', 8)
        ->where('agenda.board.columns.2.page', 1));
});
