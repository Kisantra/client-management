<?php

use App\Models\Handoff;
use App\Models\Lead;
use App\Models\Letter;
use App\Models\LetterTemplate;
use App\Models\User;
use App\Support\Attachments;
use App\Support\RolePermissions;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-21 08:00:00', 'UTC'));
    config(['services.project_management.url' => null]);
    Storage::fake('local');
    $this->admin = User::factory()->create(['name' => 'Admin', 'access_role' => 'admin']);
    $this->actingAs($this->admin);
    $this->lead = Lead::create([
        'company' => 'Rimba', 'pic' => 'Rini', 'owner' => 'Admin', 'channel' => 'instagram',
        'source' => 'Panduan SPT', 'service' => 'PPN', 'stage' => 'kontak',
        'entered_at' => '2026-12-10', 'stage_changed_at' => '2026-12-12',
    ]);
    $this->lead->stageEvents()->create(['stage' => 'lead', 'entered_at' => '2026-12-10']);
    $this->lead->stageEvents()->create(['stage' => 'kontak', 'entered_at' => '2026-12-12']);
    $this->url = route('leads.show', $this->lead);
});

it('interleaves actual activity in WITA without re-dating backfilled stages or duplicating entry', function () {
    $task = $this->lead->followUps()->create([
        'scheduled_for' => '2026-12-22', 'created_at' => '2026-12-20 15:55:00',
        'via' => 'Telepon', 'note' => 'Hubungi Rini', 'done' => true,
        'completed_at' => '2026-12-20 16:15:00', 'completed_by' => 'Dewi',
        'outcome' => 'tertarik', 'result_note' => 'Jadwalkan konsultasi',
    ]);
    $note = $this->lead->notes()->create([
        'body' => 'Permintaan masuk', 'author' => 'Admin', 'created_at' => '2026-12-20 16:01:00',
    ]);

    $props = $this->get($this->url)->assertOk()->viewData('page')['props'];
    $history = collect($props['history']);
    expect($history->pluck('kind')->all())->toBe(['completed', 'note', 'scheduled', 'stage', 'entry'])
        ->and($history->pluck('date')->all())->toBe(['2026-12-21', '2026-12-21', '2026-12-20', '2026-12-12', '2026-12-10'])
        ->and($history->pluck('time')->all())->toBe(['00:15', '00:01', '23:55', null, null])
        ->and($history[0])->toMatchArray(['followUpId' => $task->id, 'actor' => 'Dewi'])
        ->and($history[1]['noteId'])->toBe($note->id)
        ->and($history[2]['followUpId'])->toBe($task->id)
        ->and($history[3]['step'])->toBe(1)
        ->and($history[4])->toMatchArray(['step' => 0, 'detail' => 'Panduan SPT', 'title' => 'Lead masuk dari Instagram'])
        ->and($props['timeline'][0]['days'])->toBe(2)
        ->and($props['followUps'][0])->toMatchArray(['outcome' => 'Tertarik', 'resultNote' => 'Jadwalkan konsultasi'])
        ->and($props['notes'][0]['at'])->toBe('2026-12-21');
});

it('does not invent completion times or treat uncompleted follow-ups as results', function () {
    foreach ([false, true] as $done) {
        $this->lead->followUps()->create([
            'scheduled_for' => '2026-12-18', 'note' => 'Telepon', 'via' => 'Telepon', 'done' => $done,
        ]);
    }
    $history = collect($this->get($this->url)->viewData('page')['props']['history']);
    expect($history->where('kind', 'completed'))->toHaveCount(1)
        ->and($history->last())->toMatchArray(['kind' => 'completed', 'date' => null, 'time' => null])
        ->and($history->where('kind', 'scheduled'))->toHaveCount(2);
});

it('keeps note files together, includes standalone uploads once and excludes files of other leads', function () {
    $note = $this->lead->notes()->create(['body' => '', 'author' => 'Dewi']);
    $other = $this->lead->replicate();
    $other->save();
    Attachments::store($this->lead, [UploadedFile::fake()->create('bukti.pdf')], $note);
    Attachments::store($other, [UploadedFile::fake()->create('rahasia.pdf')], $note);
    [$file] = Attachments::store($this->lead, [UploadedFile::fake()->create('kontrak.pdf')]);
    Storage::disk('local')->delete($file->path);

    $props = $this->get($this->url)->assertOk()->viewData('page')['props'];
    $history = collect($props['history']);
    expect($history->where('kind', 'attachment'))->toHaveCount(1)
        ->and($history->firstWhere('kind', 'attachment')['file'])
        ->toMatchArray(['name' => 'kontrak.pdf', 'available' => false])->not->toHaveKey('path')
        ->and($history->firstWhere('kind', 'note'))->toMatchArray(['noteId' => $note->id, 'title' => 'Lampiran ditambahkan'])
        ->and(array_column($props['notes'][0]['files'], 'name'))->toBe(['bukti.pdf']);
});

it('keeps closure and reopening in order and only includes relevant audit fields', function () {
    $this->lead->update(['owner' => 'Dewi', 'email' => 'private@example.test']);
    $this->travel(5)->minutes();
    $this->post(route('leads.closure.store', $this->lead), ['reason' => 'ditolak'])->assertRedirect();
    $closed = collect($this->get($this->url)->viewData('page')['props']['history']);
    expect($closed->where('kind', 'closed'))->toHaveCount(1)
        ->and($closed->first())->toMatchArray(['kind' => 'closed', 'actor' => 'Admin', 'time' => '16:05'])
        ->and($closed->firstWhere('kind', 'owner'))->toMatchArray(['detail' => 'Admin → Dewi', 'actor' => 'Admin'])
        ->and($closed->toJson())->not->toContain('private@example.test');

    $this->travel(10)->minutes();
    $this->delete(route('leads.closure.destroy', $this->lead))->assertRedirect();
    $history = collect($this->get($this->url)->viewData('page')['props']['history']);
    expect($history->pluck('kind')->all())->toBe(['note', 'reopened', 'closed', 'owner', 'stage', 'entry'])
        ->and($history[1]['step'])->toBe(2);
});

it('scopes issued letters, received documents and audit events to module permissions', function () {
    LetterTemplate::seedDefaults();
    $letter = Letter::draft(LetterTemplate::offer(), $this->lead, $this->admin);
    $letter->update(['number' => 'PEN-042', 'issued_at' => now(), 'status' => Letter::ISSUED]);
    $letter->requestedDocuments()->create(['field_key' => 'docs', 'name' => 'Belum masuk']);
    $letter->requestedDocuments()->create([
        'field_key' => 'docs', 'name' => 'Bukti SPT', 'received_at' => now(), 'received_by' => $this->admin->id,
    ]);
    $this->lead->update(['owner' => 'Dewi']);
    $history = collect($this->get($this->url)->viewData('page')['props']['history']);
    expect($history->pluck('kind')->all())->toBe(['received', 'issued', 'draft', 'owner', 'stage', 'entry'])
        ->and($history[0])->toMatchArray(['letterId' => $letter->id, 'actor' => 'Admin', 'detail' => 'Bukti SPT · PEN-042'])
        ->and($history[1]['title'])->toContain('PEN-042');

    $this->post(route('leads.closure.store', $this->lead), ['reason' => 'ditolak'])->assertRedirect();
    $this->patch(route('team.permissions.update', 'manager'), [
        'permissions' => ['letters' => 'off', 'activity' => 'off', 'leads' => 'view'] + RolePermissions::defaults('manager'),
        'revision' => 0,
    ])->assertSessionHasNoErrors();
    $this->actingAs(User::factory()->create(['access_role' => 'manager']));
    $props = $this->get($this->url)->assertOk()->viewData('page')['props'];
    expect($props['letters'])->toBeEmpty()
        ->and(array_column($props['history'], 'kind'))->toBe(['closed', 'stage', 'entry'])
        ->and($props['history'][0])->toMatchArray(['date' => '2026-12-21', 'time' => null])->not->toHaveKey('actor');
});

it('combines client handoff milestones with effective contracts and excludes future starts', function () {
    $this->lead->update(['stage' => 'client', 'contract_start' => '2026-12-22', 'contract_months' => 12]);
    $this->lead->handoff()->create([
        'status' => Handoff::COMPLETED, 'sent_at' => now()->subDay(), 'completed_at' => now(),
        'completed_by' => 'Tim Pajak', 'pm_project_name' => 'Pelaporan',
    ]);
    $history = collect($this->get($this->url)->viewData('page')['props']['history']);
    expect($history->pluck('kind')->all())->toBe(['handedOver', 'sent', 'stage', 'entry'])
        ->and($history[0])->toMatchArray(['actor' => 'Tim Pajak', 'detail' => 'Pelaporan']);

    $this->travel(2)->days();
    $this->get($this->url)->assertInertia(fn ($page) => $page
        ->where('history.0.kind', 'contract')->where('history.0.date', '2026-12-22')
        ->where('history.0.detail', '12 bulan')->where('history.0.time', null));
});
