<?php

use App\Models\Lead;
use App\Models\User;
use App\Support\Pipeline;
use App\Support\ProjectManagement;
use App\Support\Report;

beforeEach(function () {
    $this->actingAs(User::factory()->create(['access_role' => 'admin']));
    config(['services.project_management.url' => null]);
    $this->fields = [
        'company' => 'Mentari', 'channel' => 'whatsapp', 'stage' => 'lead',
        'value' => 3500000, 'entered_at' => today()->toDateString(),
    ];
    $this->choices = [
        ['main' => 'Pajak', 'subservices' => ['SP2DK', 'PPN']],
        ['main' => 'Legal', 'subservices' => ['Pendirian CV', 'Pendirian PT']],
        ['main' => 'Sistem Digital'],
    ];
});

it('offers just the four main services and keeps the legacy service mapping', function () {
    $main = ['Legal', 'Digital Marketing', 'Sistem Digital', 'Pajak'];
    $this->get(route('leads.create'))->assertInertia(fn ($page) => $page
        ->where('pipeline.services', $main)->where('services', Pipeline::serviceCatalog()));
    expect(Pipeline::legacyService('Pendirian PT'))->toBe(['Legal' => ['Pendirian PT']])
        ->and(Pipeline::legacyService('Audit Internal'))->toBe(['Pajak' => ['Audit Internal']])
        ->and(Pipeline::legacyService('Konsultasi Umum'))->toBe(['Pajak' => ['Konsultasi Umum']]);
});

it('round trips multiple services, optional details and one estimate across the CRM', function () {
    $this->post(route('leads.store'), $this->fields + ['services' => $this->choices])
        ->assertSessionHasNoErrors()->assertRedirect();
    $lead = Lead::sole();
    $expected = [
        'Legal' => ['Pendirian PT', 'Pendirian CV'],
        'Sistem Digital' => [],
        'Pajak' => ['PPN', 'SP2DK'],
    ];
    $summary = 'Legal (Pendirian PT, Pendirian CV) · Sistem Digital · Pajak (PPN, SP2DK)';
    expect($lead->serviceChoices())->toBe($expected)
        ->and($lead->serviceSummary())->toBe($summary)
        ->and(ProjectManagement::payload($lead)['service'])->toBe($summary)
        ->and(Report::make('bulan')->leadRows()[0]['Layanan'])->toBe($summary);
    foreach (['leads.show', 'leads.edit'] as $route) {
        $this->get(route($route, $lead))->assertInertia(fn ($page) => $page->where('lead.serviceChoices', $expected));
    }
    $this->get(route('letters.create'))->assertInertia(fn ($page) => $page->where('leads.0.service', $summary));
    $this->get(route('leads', ['q' => 'sp2dk', 'grup' => 'layanan']))->assertInertia(fn ($page) => $page
        ->where('totals.count', 1)->where('totals.value', 3500000)
        ->has('groups', 1)->where('groups.0.label', 'Legal + Sistem Digital + Pajak')
        ->where('groups.0.rows.data.0.service', $summary));
    $this->post(route('leads.update', $lead), $this->fields + ['services' => [['main' => 'Pajak', 'subservices' => []]]])
        ->assertSessionHasNoErrors();
    expect($lead->refresh()->serviceChoices())->toBe(['Pajak' => []]);
    $this->post(route('leads.update', $lead), $this->fields + ['services' => [['main' => 'Pajak', 'subservices' => ['PPN']]]])
        ->assertSessionHasNoErrors();
    expect($lead->refresh()->serviceSummary())->toBe('Pajak (PPN)');
});

it('finds clients by any selected main or subservice, including categories with spaces', function () {
    $this->post(route('leads.store'), [
        'stage' => 'client', 'services' => [
            ['main' => 'Digital Marketing', 'subservices' => ['Google Ads', 'SEO']],
            ['main' => 'Pajak'],
        ],
    ] + $this->fields)->assertSessionHasNoErrors();
    foreach (['Digital Marketing', 'Google Ads', 'SEO', 'Pajak'] as $filter) {
        $this->get(route('clients', ['layanan' => $filter]))->assertInertia(fn ($page) => $page
            ->where('services', ['Digital Marketing', 'Google Ads', 'Pajak', 'SEO'])->has('rows.data', 1));
    }
    $this->get(route('clients', ['layanan' => 'Legal']))->assertInertia(fn ($page) => $page->has('rows.data', 0));
    $this->get(route('clients', ['q' => 'google ads']))->assertInertia(fn ($page) => $page->has('rows.data', 1));
    Lead::sole()->update(['status' => Lead::CLOSED, 'closed_at' => today()]);
    $this->get(route('leads.archive', ['q' => 'seo']))->assertInertia(fn ($page) => $page->has('rows', 1));
});

it('groups migrated subservices with the parent and allows saving old custom text unchanged', function () {
    $current = Lead::create($this->fields + [
        'service' => 'PPN', 'service_choices' => ['Pajak' => ['PPN']], 'stage_changed_at' => today(),
    ]);
    $this->post(route('leads.store'), [...$this->fields, 'company' => 'Cahaya', 'services' => [['main' => 'Pajak']]])->assertSessionHasNoErrors();
    $this->get(route('leads', ['grup' => 'layanan']))->assertInertia(fn ($page) => $page
        ->has('groups', 1)->where('groups.0.key', 'Pajak')->where('groups.0.count', 2));
    $current->update(['service' => 'Layanan khusus lama', 'service_choices' => null]);
    $this->post(route('leads.update', $current), $this->fields + ['service' => 'Layanan khusus lama'])
        ->assertSessionHasNoErrors();
    expect($current->refresh()->serviceSummary())->toBe('Layanan khusus lama');
});

it('preserves a retired subservice only on records that already used it', function () {
    $lead = Lead::create($this->fields + [
        'service' => 'PPN', 'service_choices' => ['Pajak' => ['PPN']], 'stage_changed_at' => today(),
    ]);
    config(['pipeline.services.Pajak' => ['SP2DK']]);
    $this->get(route('leads.edit', $lead))->assertInertia(fn ($page) => $page
        ->where('services.Pajak', ['SP2DK', 'PPN']));
    $this->get(route('leads', ['grup' => 'layanan']))->assertInertia(fn ($page) => $page
        ->where('groups.0.key', 'Pajak'));
    $data = $this->fields + ['services' => [['main' => 'Pajak', 'subservices' => ['PPN']]]];
    $this->post(route('leads.update', $lead), $data)->assertSessionHasNoErrors();
    expect($lead->refresh()->serviceSummary())->toBe('Pajak (PPN)');
    $this->postJson(route('leads.store'), $data)->assertUnprocessable();
});

it('offers four digital systems and keeps earlier selections on their own records', function () {
    $systems = ['Sistem Finance', 'Sistem Marketing', 'Sistem Attendance', 'Sistem Project Management'];
    $lead = Lead::create($this->fields + [
        'service' => 'Sistem Digital', 'service_choices' => ['Sistem Digital' => ['Website']], 'stage_changed_at' => today(),
    ]);
    foreach (['lead', 'client'] as $stage) {
        $this->get(route('leads.create', ['tahap' => $stage]))->assertInertia(fn ($page) => $page
            ->where('services.Sistem Digital', $systems));
    }
    $this->get(route('leads.edit', $lead))->assertInertia(fn ($page) => $page
        ->where('services.Sistem Digital', [...$systems, 'Website']));
    $this->post(route('leads.update', $lead), $this->fields + ['services' => [
        ['main' => 'Sistem Digital', 'subservices' => ['Website', ...$systems]],
    ]])->assertSessionHasNoErrors();
    expect($lead->refresh()->serviceChoices())->toBe(['Sistem Digital' => [...$systems, 'Website']]);
});

it('mixes typed and listed names, scopes them to one lead and keeps them searchable', function () {
    $this->post(route('leads.store'), $this->fields + ['services' => [
        ['main' => 'Sistem Digital', 'subservices' => ['Sistem Finance'], 'custom' => ['  Integrasi    kasir  ', 'Portal mitra']],
        ['main' => 'Legal', 'custom' => ['Telaah kontrak & NDA']],
    ]])->assertSessionHasNoErrors();

    $lead = Lead::sole();
    $choices = ['Legal' => ['Telaah kontrak & NDA'], 'Sistem Digital' => ['Sistem Finance', 'Integrasi kasir', 'Portal mitra']];
    expect($lead->serviceChoices())->toBe($choices)
        ->and($lead->service)->toBe('Legal + Sistem Digital')
        ->and($lead->serviceSummary())->toBe('Legal (Telaah kontrak & NDA) · Sistem Digital (Sistem Finance, Integrasi kasir, Portal mitra)');
    $this->get(route('leads.edit', $lead))->assertInertia(fn ($page) => $page
        ->where('lead.serviceChoices', $choices)->where('services', Pipeline::serviceCatalog($choices)));
    $this->get(route('leads.create'))->assertInertia(fn ($page) => $page->where('services', Pipeline::serviceCatalog()));
    $this->get(route('leads', ['q' => 'integrasi kasir', 'grup' => 'layanan']))->assertInertia(fn ($page) => $page
        ->where('totals.count', 1)->where('groups.0.key', 'Legal + Sistem Digital'));

    $this->post(route('leads.update', $lead), [
        'stage' => 'client',
        'services' => [
            ['main' => 'Sistem Digital', 'subservices' => ['Portal mitra'], 'custom' => ['Toko online']],
            ['main' => 'Legal'],
        ],
    ] + $this->fields)->assertSessionHasNoErrors();
    expect($lead->refresh()->serviceChoices())->toBe(['Legal' => [], 'Sistem Digital' => ['Portal mitra', 'Toko online']]);
    $this->get(route('clients', ['layanan' => 'Toko online']))->assertInertia(fn ($page) => $page->has('rows.data', 1));
    $this->get(route('clients', ['layanan' => 'Integrasi kasir']))->assertInertia(fn ($page) => $page->has('rows.data', 0));
});

it('rejects invalid typed names without changing the catalogue', function ($custom) {
    $this->postJson(route('leads.store'), $this->fields + [
        'services' => [['main' => 'Pajak', 'custom' => $custom]],
    ])->assertUnprocessable();
    expect(Lead::count())->toBe(0);
})->with([
    'blank' => [['   ']],
    'too long' => [[str_repeat('a', 81)]],
    'nested payload' => [[['name' => 'No']]],
    'duplicate' => [['Review  SPT', ' review spt ']],
    'listed name' => [['ppn']],
    'another category' => [['Pendirian PT']],
    'main name' => [['Digital Marketing']],
    'reserved filter' => [['semua']],
]);

it('rejects invalid, empty, duplicate or unrelated selections', function ($payload) {
    $this->postJson(route('leads.store'), $this->fields + $payload)->assertUnprocessable();
    expect(Lead::count())->toBe(0);
})->with([
    'empty' => [['services' => []]],
    'unknown main' => [['services' => [['main' => 'Lainnya']]]],
    'unknown subservice' => [['services' => [['main' => 'Pajak', 'subservices' => ['Lainnya']]]]],
    'cross category' => [['services' => [['main' => 'Legal', 'subservices' => ['PPN']]]]],
    'duplicate main' => [['services' => [['main' => 'Legal'], ['main' => 'Legal']]]],
    'duplicate subservice' => [['services' => [['main' => 'Pajak', 'subservices' => ['PPN', 'PPN']]]]],
    'invalid legacy input' => [['service' => 'Lainnya']],
    'mixed' => [['services' => [['main' => 'Legal']], 'service' => 'Pajak']],
]);
