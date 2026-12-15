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
    $this->get(route('dashboard', ['kind' => 'followup', 'agenda' => 'done']))->assertInertia(fn ($page) => $page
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
    $this->get(route('dashboard', ['agendaPage' => 2]))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.all.today', 6)->where('agenda.page', 2)
        ->where('agenda.last', 2)->has('agenda.items', 1));
});
