<?php

use App\Models\Lead;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

beforeEach(function () {
    config(['services.photon.url' => 'https://photon.test/api/']);
    $this->actingAs(User::factory()->create(['access_role' => 'admin']));
    $this->url = route('leads.locate');
    $this->street = [
        'properties' => [
            'countrycode' => 'ID', 'type' => 'street', 'name' => 'Jalan Ahmad Yani',
            'district' => 'Sungai Pinang Dalam', 'city' => 'Samarinda',
        ],
        'geometry' => ['coordinates' => [117.1595192, -0.4765237]],
    ];
});

it('only sends the location to Photon and returns distinct Indonesian matches in order', function () {
    $area = ['properties' => ['countrycode' => 'ID', 'type' => 'city', 'name' => 'Samarinda']] + $this->street;
    $foreign = ['properties' => ['countrycode' => 'MY', 'name' => 'Other']] + $this->street;
    Http::fake(['photon.test/*' => Http::response(['features' => [
        $foreign, [], ['geometry' => ['coordinates' => [0, 120]]] + $this->street,
        $this->street, $this->street, $area,
    ]])]);
    $payload = ['address' => 'Jl. Ahmad Yani No. 12, Ruko Blok B', 'city' => 'Samarinda', 'pic' => 'Rahasia'];
    $this->postJson($this->url, $payload)->assertOk()
        ->assertJsonCount(2, 'results')
        ->assertJsonPath('results.0', [
            'label' => 'Jalan Ahmad Yani, Sungai Pinang Dalam, Samarinda',
            'lat' => -0.476524, 'lng' => 117.159519, 'kind' => 'street',
        ])->assertJsonPath('results.1.kind', 'area');

    $this->postJson($this->url, $payload)->assertOk();
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $request) => $request->data() === [
        'q' => 'Jalan Ahmad Yani 12, Samarinda', 'countrycode' => 'ID', 'limit' => 6,
    ]);
    expect(Lead::count())->toBe(0);
});

it('retries at street level without losing the city and handles an empty result', function () {
    Http::fakeSequence()->push(['features' => []])->push(['features' => [$this->street]])->push(['features' => []]);
    $this->postJson($this->url, ['address' => 'Jl. Ahmad Yani No. 12', 'city' => 'Samarinda'])
        ->assertOk()->assertJsonPath('results.0.kind', 'street');
    Http::assertSent(fn (Request $request) => $request['q'] === 'Jalan Ahmad Yani, Samarinda');
    $this->postJson($this->url, ['city' => 'Makassar'])->assertOk()->assertExactJson(['results' => []]);
});

it('rejects invalid lookups and keeps searches within lead management permissions', function () {
    Http::fake();
    $this->postJson($this->url, [])->assertUnprocessable();
    $this->postJson($this->url, ['address' => 'Jl.'])->assertUnprocessable();
    $this->postJson($this->url, ['address' => str_repeat('a', 201)])->assertUnprocessable();
    $permissions = ['leads' => 'view'] + RolePermissions::defaults('manager');
    $this->patch(route('team.permissions.update', 'manager'), ['permissions' => $permissions, 'revision' => 0])
        ->assertSessionHasNoErrors();
    $this->actingAs(User::factory()->create(['access_role' => 'manager']))
        ->postJson($this->url, ['city' => 'Samarinda'])->assertForbidden();
    Http::assertNothingSent();
});

it('does not cache an upstream outage or expose its response', function () {
    Http::fakeSequence()->push('upstream details', 503)->push(['features' => [$this->street]]);
    $this->postJson($this->url, ['address' => 'Jalan Ahmad Yani'])->assertStatus(503)->assertDontSee('upstream details');
    $this->postJson($this->url, ['address' => 'Jalan Ahmad Yani'])->assertOk()->assertJsonCount(1, 'results');
});

it('remembers estimated pins and clears the estimate when a user sets a point or removes it', function () {
    $base = [
        'company' => 'Mentari', 'service' => 'PPN', 'stage' => 'lead', 'entered_at' => today()->toDateString(),
        'channel' => 'whatsapp', 'address' => 'Jl. Ahmad Yani', 'city' => 'Samarinda',
    ];
    $this->post(route('leads.store'), $base + ['office_precision' => 'street'])->assertSessionHasErrors('office_lat');
    $this->post(route('leads.store'), $base + [
        'office_lat' => -0.476524, 'office_lng' => 117.159519, 'office_precision' => 'street',
    ])->assertSessionHasNoErrors();
    $lead = Lead::sole();
    foreach (['leads.show', 'leads.edit'] as $route) {
        $this->get(route($route, $lead))->assertOk()->assertInertia(fn ($page) => $page
            ->where('lead.officePrecision', 'street')->where('lead.office.lng', 117.159519));
    }

    $this->post(route('leads.update', $lead), $base + ['office_lat' => -0.501, 'office_lng' => 117.1])
        ->assertSessionHasNoErrors();
    expect($lead->refresh())->office_precision->toBeNull()->office_lat->toBe(-0.501);
    $this->post(route('leads.update', $lead), $base + ['office_lat' => '', 'office_lng' => ''])
        ->assertSessionHasNoErrors();
    expect($lead->refresh())->office_precision->toBeNull()->office_lat->toBeNull()->office_lng->toBeNull();
});
