<?php

use App\Models\Activity;
use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Models\Letter;
use App\Models\User;
use App\Support\LeadIdentity;
use App\Support\RolePermissions;
use Inertia\Support\SessionKey;

beforeEach(function () {
    $this->actingAs(User::factory()->create(['access_role' => 'admin']));
    config(['services.project_management.url' => null]);
    $this->lookup = route('leads.duplicates');
    $this->fields = [
        'entity' => 'PT', 'company' => 'Timur Lestari', 'phone' => '0812-3456-7890',
        'email' => 'finance@example.test', 'npwp' => '12.345.678.9-123.000',
        'channel' => 'whatsapp', 'service' => 'PPh Badan', 'stage' => 'lead',
        'entered_at' => today()->toDateString(),
    ];
    $this->record = fn (array $overrides = []) => Lead::create([
        ...$this->fields, 'stage_changed_at' => today(), ...$overrides,
    ]);
});

it('recognizes existing clients across formats and returns just the review fields', function () {
    $client = ($this->record)(['stage' => 'client', 'owner' => 'Dewi']);
    $response = $this->postJson($this->lookup, [
        'company' => ' PT. TIMUR–Lestari ', 'email' => 'Finance@Example.TEST',
        'phone' => '+62 (0)812 3456 7890', 'npwp' => '0123456789123000',
    ])->assertOk()->assertJsonPath('total', 1);

    expect($response->json('matches'))->toBe([[
        'id' => $client->id, 'company' => 'PT Timur Lestari', 'stage' => 'Client aktif',
        'archived' => false, 'owner' => 'Dewi', 'fields' => ['npwp', 'phone', 'email', 'company'],
    ]])->and($response->json('confirmation'))->toHaveLength(64)
        ->and($client->toArray())->not->toHaveKeys(LeadIdentity::COLUMNS);
    expect($response->headers->get('Cache-Control'))->toContain('no-store');
});

it('identifies a match from a single contact or name', function (string $key, string $value) {
    $lead = ($this->record)();
    $this->postJson($this->lookup, [$key => $value])->assertOk()
        ->assertJsonPath('matches.0.id', $lead->id)->assertJsonPath('matches.0.fields', [$key]);
})->with([
    ['phone', '6281234567890'], ['phone', '812 3456 7890'], ['phone', '0062 81234567890'],
    ['email', ' FINANCE@EXAMPLE.TEST '], ['npwp', '123456789123000'],
    ['company', 'Timur    Lestari'], ['company', 'P.T. Timur-Lestari'],
]);

it('does not match empty fields, incomplete numbers, unrelated names or email aliases', function () {
    ($this->record)();
    ($this->record)(['company' => 'CV', 'email' => null, 'phone' => '0000000000', 'npwp' => '00.000.000.0-000.000']);
    foreach ([[], ['phone' => '0812', 'npwp' => '12345', 'company' => 'Timur'],
        ['phone' => '0000000000', 'npwp' => '000000000000000', 'company' => 'CV'],
        ['company' => 'Timur Lestari Baru', 'email' => 'finance+sales@example.test']] as $fields) {
        $this->postJson($this->lookup, $fields)->assertExactJson(['matches' => [], 'total' => 0, 'confirmation' => null]);
    }
});

it('ranks tax and contact matches ahead of name alone and separates archived leads', function () {
    $archived = ($this->record)(['status' => Lead::CLOSED, 'closed_at' => now(), 'phone' => null, 'email' => null]);
    $client = ($this->record)(['stage' => 'client', 'npwp' => null]);
    for ($i = 0; $i < 6; $i++) {
        ($this->record)(['npwp' => null, 'email' => null, 'phone' => null]);
    }

    $this->postJson($this->lookup, $this->fields)->assertOk()
        ->assertJsonPath('total', 8)->assertJsonCount(5, 'matches')
        ->assertJsonPath('matches.0.id', $archived->id)->assertJsonPath('matches.0.archived', true)
        ->assertJsonPath('matches.1.id', $client->id);
});

it('requires a reviewed match before creating anything and permits a separate record', function () {
    ($this->record)();
    $fields = [...$this->fields, 'note' => 'Catatan awal', 'after' => 'penawaran'];
    $this->from(route('leads.create'))->withHeader('X-Inertia', 'true')
        ->post(route('leads.store'), $fields)->assertSessionHasErrors('duplicates')
        ->assertSessionHas(SessionKey::FLASH_DATA.'.leadDuplicates.total', 1);
    expect(Lead::count())->toBe(1)->and(LeadStageEvent::count())->toBe(0)->and(Letter::count())->toBe(0);
    $this->assertDatabaseCount('lead_notes', 0);

    $confirmation = session(SessionKey::FLASH_DATA.'.leadDuplicates.confirmation');
    $this->post(route('leads.store'), [...$fields, 'after' => 'surat', 'duplicate_confirmation' => $confirmation])
        ->assertSessionHasNoErrors()->assertRedirect(route('letters.create', ['lead' => Lead::max('id')]));
    expect(Lead::count())->toBe(2)->and(LeadStageEvent::count())->toBe(1);
    $this->assertDatabaseCount('lead_notes', 1);
});

it('rechecks the identity and results instead of accepting a stale confirmation', function () {
    ($this->record)();
    $token = $this->postJson($this->lookup, $this->fields)->json('confirmation');
    $fields = [...$this->fields, 'duplicate_confirmation' => $token];
    $this->postJson(route('leads.store'), [...$fields, 'phone' => '081211112222'])
        ->assertUnprocessable()->assertJsonValidationErrors('duplicates');
    ($this->record)(['company' => 'Data baru']);
    $this->postJson(route('leads.store'), $fields)->assertJsonValidationErrors('duplicates');
    expect(Lead::count())->toBe(2);
});

it('excludes the edited lead, warns only on identity changes and refreshes its indexes', function () {
    $lead = ($this->record)();
    $url = route('leads.update', $lead);
    $this->postJson($this->lookup, ['editing' => $lead->id, 'company' => 'Bumi Baru'])->assertJsonPath('total', 0);
    $other = ($this->record)(['company' => 'Bumi Baru', 'phone' => null, 'npwp' => null]);
    $this->post($url, [...$this->fields, 'city' => 'Makassar'])->assertSessionHasNoErrors();
    $changes = [...$this->fields, 'company' => 'Bumi Baru', 'email' => '', 'phone' => '', 'npwp' => ''];
    $this->post($url, $changes)->assertSessionHasErrors('duplicates');
    expect($lead->refresh()->company)->toBe('Timur Lestari');
    $token = $this->postJson($this->lookup, [...$changes, 'editing' => $lead->id])
        ->assertJsonPath('matches.0.id', $other->id)->json('confirmation');
    $this->post($url, [...$changes, 'duplicate_confirmation' => $token])->assertSessionHasNoErrors();
    $this->postJson($this->lookup, ['company' => 'Timur Lestari', 'phone' => $this->fields['phone']])
        ->assertJsonPath('total', 0);
    $this->postJson($this->lookup, ['company' => 'Bumi Baru'])->assertJsonPath('total', 2);
    expect($lead->refresh()->phone_key)->toBeNull();
    $logged = collect(Activity::latest('id')->first()->diff)->pluck('field');
    expect($logged)->toContain('company')->and($logged->intersect(LeadIdentity::COLUMNS))->toBeEmpty();
});

it('rejects malformed previews and limits contact checks to lead editors', function () {
    $this->postJson($this->lookup, ['phone' => ['test'], 'editing' => -1, 'company' => str_repeat('a', 121)])
        ->assertJsonValidationErrors(['phone', 'editing', 'company']);
    $this->postJson($this->lookup, ['editing' => 999999])->assertNotFound();
    $this->patch(route('team.permissions.update', 'manager'), [
        'permissions' => ['leads' => 'view'] + RolePermissions::defaults('manager'), 'revision' => 0,
    ])->assertSessionHasNoErrors();
    $this->actingAs(User::factory()->create(['access_role' => 'manager']))
        ->postJson($this->lookup, $this->fields)->assertForbidden();
});
