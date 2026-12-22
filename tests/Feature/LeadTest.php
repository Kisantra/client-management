<?php

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Exceptions;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use League\Flysystem\UnableToCreateDirectory;
use League\Flysystem\UnableToWriteFile;

beforeEach(function () {
    // The Leads page opens on this month, even on its first three days.
    $this->travelTo(Carbon::parse('2026-08-20 10:00'));
    $this->actingAs(User::factory()->create(['name' => 'Admin', 'access_role' => 'admin']));
    Storage::fake('local');
});

/** A lead sitting well inside its stage's tolerance. */
function lead(array $attributes = []): Lead
{
    return Lead::create([
        'entity' => 'PT',
        'company' => 'Sinar Rejeki',
        'pic' => 'Dewi Wijaya',
        'channel' => 'instagram',
        'source' => 'Batas Lapor SPT Badan',
        'service' => 'PPh Badan',
        'value' => 40_000_000,
        'stage' => 'lead',
        'entered_at' => Carbon::today()->subDays(3),
        'stage_changed_at' => Carbon::today()->subDays(3),
        'last_contact_at' => Carbon::today()->subDays(3),
        ...$attributes,
    ]);
}

it('lists leads with stage counts and totals', function () {
    lead();
    lead(['company' => 'Bumi Artha', 'stage' => 'deal', 'value' => 10_000_000]);

    $this->get(route('leads'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('leads')
            ->where('totals.count', 2)
            ->where('totals.value', 50_000_000)
            ->has('rows.data', 2)
            ->where('stages.0.key', 'lead')
            ->where('stages.0.count', 1)
        );
});

it('shows the team owner separately from the client contact and lead source', function () {
    lead(['owner' => 'Rani Wijaya', 'pic' => 'Dewi', 'source' => 'Panduan SPT']);
    lead(['company' => 'Belum Dibagi', 'owner' => null]);

    $this->get(route('leads', ['q' => 'Rani']))->assertInertia(fn ($page) => $page
        ->has('rows.data', 1)
        ->where('rows.data.0.owner', 'Rani Wijaya')
        ->where('rows.data.0.pic', 'Dewi')
        ->where('rows.data.0.channel', 'instagram')
        ->where('rows.data.0.source', 'Panduan SPT'));

    $this->get(route('leads', ['q' => 'Belum Dibagi']))->assertInertia(fn ($page) => $page
        ->where('rows.data.0.owner', null));

    $this->get(route('leads', ['q' => 'Rani', 'view' => 'papan']))->assertInertia(fn ($page) => $page
        ->where('columns.0.rows.0.owner', 'Rani Wijaya'));
});

it('defaults staff to their own leads on both views and honours a manual owner filter', function () {
    $staff = User::factory()->create(['name' => 'Ayu Putri', 'access_role' => 'staff', 'role' => 'Marketing']);
    $this->actingAs($staff);
    $mine = lead(['owner' => $staff->name, 'stage' => 'deal', 'value' => 9_000_000]);
    lead(['owner' => $staff->name, 'status' => Lead::CLOSED]);
    $other = lead(['owner' => 'Bayu']);
    lead(['owner' => 'Bayu', 'status' => Lead::CLOSED]);
    lead(['owner' => null]);

    $this->get(route('leads'))->assertInertia(fn ($page) => $page
        ->where('defaultPj', $staff->name)->where('filters.pj', $staff->name)
        ->where('period.key', 'bulan-ini')->where('rows.data.0.id', $mine->id)
        ->where('totals.count', 1)->where('totals.value', 9_000_000)
        ->where('stages.4.count', 1)->where('closedCount', 1));
    $this->get(route('leads', ['view' => 'papan']))->assertInertia(fn ($page) => $page
        ->where('filters.pj', $staff->name)->where('columns.0.count', 0)
        ->where('columns.4.rows.0.id', $mine->id));
    $this->get(route('leads', ['pj' => 'semua', 'view' => 'papan']))->assertInertia(fn ($page) => $page
        ->where('defaultPj', $staff->name)->where('filters.pj', 'semua')
        ->where('totals.count', 3)->where('columns.0.count', 2));
    $this->get(route('leads', ['pj' => 'Bayu', 'grup' => 'pj']))->assertInertia(fn ($page) => $page
        ->where('groups.0.key', 'Bayu')->where('groups.0.rows.data.0.id', $other->id));
    $this->get(route('leads', ['pj' => 'tanpa']))->assertInertia(fn ($page) => $page
        ->where('rows.total', 1)->where('rows.data.0.owner', null));
    $this->get(route('leads.archive'))->assertInertia(fn ($page) => $page
        ->where('filters.pj', 'semua')->has('rows', 2));
});

it('starts with all owners for elevated roles regardless of job title', function (string $role) {
    $this->actingAs(User::factory()->create(['access_role' => $role, 'role' => 'Staff']));
    lead(['owner' => 'Ayu']);
    lead(['owner' => null]);

    $this->get(route('leads'))->assertInertia(fn ($page) => $page
        ->where('defaultPj', 'semua')->where('filters.pj', 'semua')->where('rows.total', 2));
    $this->get(route('leads', ['view' => 'papan']))->assertInertia(fn ($page) => $page
        ->where('filters.pj', 'semua')->where('columns.0.count', 2));
})->with(['admin', 'direktur', 'manager']);

it('filters the entire pipeline by exact owner including unassigned leads', function () {
    lead(['owner' => 'Ayu', 'stage' => 'deal', 'value' => 9_000_000]);
    lead(['owner' => 'Ayu Lestari']);
    lead(['owner' => 'Ayu', 'status' => Lead::CLOSED]);
    lead(['owner' => 'Ayu', 'stage' => 'client']);
    lead(['owner' => 'Ayu', 'entered_at' => '2026-07-11']);
    lead(['owner' => null]);
    lead(['owner' => '']);

    $this->get(route('leads', ['pj' => 'Ayu']))->assertInertia(fn ($page) => $page
        ->where('filters.pj', 'Ayu')->where('totals.count', 1)
        ->where('totals.deals', 1)->where('totals.value', 9_000_000)
        ->where('closedCount', 1)->where('stages.4.count', 1)
        ->where('rows.data.0.owner', 'Ayu'));
    $this->get(route('leads', ['pj' => 'tanpa']))->assertInertia(fn ($page) => $page
        ->where('totals.count', 2)->where('closedCount', 0));
    $this->get(route('leads', ['pj' => 'Ayu', 'view' => 'papan', 'grup' => 'channel', 'bagian' => 'web']))
        ->assertInertia(fn ($page) => $page
            ->where('groups', [])->where('rows', null)->where('totals.count', 1)
            ->where('columns.0.count', 0)->where('columns.4.rows.0.owner', 'Ayu'));
});

it('shows every matching group and sorts its rows independently of the other groups', function () {
    foreach (range(1, 7) as $i) {
        lead(['owner' => 'Ayu', 'value' => $i * 1_000_000]);
    }
    lead(['owner' => 'Bayu', 'stage' => 'deal', 'value' => 3_000_000, 'service' => 'PPN', 'channel' => 'web']);
    lead(['owner' => null, 'value' => 1_000_000]);
    lead(['owner' => '', 'value' => 2_000_000]);
    lead(['owner' => 'Ayu', 'status' => Lead::CLOSED]);

    $this->get(route('leads', ['grup' => 'pj', 'urut' => 'nilai', 'page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 10)->where('totals.value', 34_000_000)
            ->where('groups.0.label', 'Ayu')->where('groups.0.count', 7)
            ->where('groups.0.value', 28_000_000)->where('groups.2.key', 'tanpa')
            ->where('groups.2.count', 2)->where('rows', null)
            ->where('groups.0.rows.total', 7)->has('groups.0.rows.data', 2)
            ->where('groups.0.rows.data.0.value', 2_000_000)
            ->where('groups.1.rows.data.0.owner', 'Bayu')->has('groups.2.rows.data', 2));
    $this->get(route('leads', ['grup' => 'pj', 'bagian' => 'tanpa']))
        ->assertInertia(fn ($page) => $page->where('groups.2.rows.total', 2)->where('groups.2.rows.data.0.owner', null));
    foreach (['tahap' => 'deal', 'layanan' => 'PPN', 'channel' => 'web'] as $grup => $bagian) {
        $this->get(route('leads', compact('grup', 'bagian')))->assertInertia(fn ($page) => $page
            ->has('groups', 2)->where('groups.1.key', $bagian)
            ->has('groups.0.rows.data', 5)->where('groups.0.rows.total', 9)
            ->where('groups.1.rows.total', 1)->where('groups.1.rows.data.0.owner', 'Bayu'));
    }
    $this->get(route('leads', ['grup' => 'pj', 'bagian' => 'Ayu', 'channel' => 'web']))
        ->assertInertia(fn ($page) => $page->has('groups', 1)->where('groups.0.key', 'Bayu'));
    $this->get(route('leads', ['grup' => 'unknown']))
        ->assertInertia(fn ($page) => $page->where('groups', [])->where('rows.total', 10));
});

it('paginates multiple groups at once and clamps each page to its own results', function () {
    foreach (['Ayu Putri', 'Bayu'] as $owner) {
        foreach (range(1, 12) as $value) {
            lead(compact('owner', 'value'));
        }
    }
    lead(['owner' => null]);
    $filters = ['grup' => 'pj', 'urut' => 'nilai'];

    $this->get(route('leads', $filters))->assertInertia(fn ($page) => $page
        ->where('totals.count', 25)->has('groups', 3)
        ->has('groups.0.rows.data', 5)->where('groups.0.rows.data.0.value', 12)
        ->has('groups.1.rows.data', 5)->where('groups.1.rows.data.0.value', 12)
        ->has('groups.2.rows.data', 1));

    $this->get(route('leads', $filters + ['halaman' => ['Ayu Putri' => 2, 'Bayu' => 99]]))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 25)->where('groups.0.count', 12)
            ->where('groups.0.rows.current', 2)->where('groups.0.rows.from', 6)
            ->where('groups.0.rows.data.0.owner', 'Ayu Putri')->where('groups.0.rows.data.0.value', 7)
            ->where('groups.1.rows.current', 3)->where('groups.1.rows.to', 12)
            ->where('groups.1.rows.data.0.owner', 'Bayu')->where('groups.1.rows.data.0.value', 2)
            ->where('groups.2.rows.current', 1)->has('groups.2.rows.data', 1));
});

it('leaves running clients to the Clients page', function () {
    lead();
    lead(['company' => 'Bumi Artha', 'stage' => 'client']);

    $this->get(route('leads'))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 1)
            ->has('rows.data', 1)
            ->has('stages', 5)
            ->where('stages.4.key', 'deal')
            // The sidebar badge agrees with the page it opens.
            ->where('counts.leads', 1)
        );

    $this->get(route('leads', ['tahap' => 'client']))
        ->assertInertia(fn ($page) => $page
            ->where('filters.tahap', 'semua')
            ->has('rows.data', 1)
        );

    $this->get(route('leads', ['view' => 'papan']))
        ->assertInertia(fn ($page) => $page->has('columns', 5));
});

it('marks a lead stalled once it passes its stage tolerance', function () {
    // Deal tolerates five days; this one has sat for eight.
    lead(['stage' => 'deal', 'stage_changed_at' => Carbon::today()->subDays(8)]);
    lead(['company' => 'Bumi Artha']);

    expect(Lead::stalled()->count())->toBe(1);

    $this->get(route('leads', ['status' => 'mandek']))
        ->assertInertia(fn ($page) => $page
            ->has('rows.data', 1)
            ->where('rows.data.0.stalled', true)
            ->where('rows.data.0.threshold', 5)
            ->where('rows.data.0.daysInStage', 8)
        );
});

it('filters by stage, channel, search and entry date', function () {
    lead();
    lead(['company' => 'Bumi Artha', 'channel' => 'tiktok', 'stage' => 'proposal']);
    lead([
        'company' => 'Nusa Jaya',
        'entered_at' => Carbon::today()->subDays(200),
        'stage_changed_at' => Carbon::today()->subDays(200),
    ]);

    $this->get(route('leads', ['tahap' => 'proposal']))
        ->assertInertia(fn ($page) => $page->has('rows.data', 1));

    $this->get(route('leads', ['channel' => 'tiktok']))
        ->assertInertia(fn ($page) => $page->has('rows.data', 1));

    $this->get(route('leads', ['q' => 'nusa', 'periode' => 'semua']))
        ->assertInertia(fn ($page) => $page->where('rows.data.0.company', 'PT Nusa Jaya'));

    $this->get(route('leads', ['dari' => Carbon::today()->subDays(7)->toDateString()]))
        ->assertInertia(fn ($page) => $page->has('rows.data', 2));
});

it('summarises leads by entry date, excluding missing estimates and inactive deals', function () {
    lead(['entered_at' => '2026-07-31', 'value' => 80_000_000]);
    lead(['entered_at' => '2026-08-01', 'value' => 40_000_000]);
    lead(['entered_at' => '2026-08-16', 'value' => 0]);
    lead(['entered_at' => '2026-08-17', 'value' => 10_000_000, 'stage' => 'deal']);
    lead(['entered_at' => '2026-08-20', 'stage' => 'deal', 'status' => Lead::CLOSED]);
    lead(['entered_at' => '2026-08-20', 'stage' => 'client']);

    $this->get(route('leads'))->assertInertia(fn ($page) => $page
        ->where('period.key', 'bulan-ini')
        ->where('period.from', '2026-08-01')
        ->where('period.to', '2026-08-31')
        ->where('totals.count', 3)
        ->where('totals.value', 50_000_000)
        ->where('totals.highest', 40_000_000)
        ->where('totals.estimated', 2)
        ->where('totals.average', 25_000_000)
        ->where('totals.deals', 1)
        ->where('totals.dealValue', 10_000_000)
        ->where('closedCount', 1)
        ->where('rows.total', 3)
    );

    $this->get(route('leads', ['periode' => 'minggu-ini', 'view' => 'papan']))
        ->assertInertia(fn ($page) => $page
            ->where('period.from', '2026-08-17')
            ->where('period.to', '2026-08-23')
            ->where('totals.count', 1)
            ->where('totals.average', 10_000_000)
            ->where('totals.deals', 1)
            ->where('columns.4.count', 1)
            ->where('columns.0.count', 0)
        );

    $this->get(route('leads', ['periode' => 'minggu-lalu']))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 1)
            ->where('totals.average', null)
            ->where('totals.estimated', 0)
        );

    $this->get(route('leads', ['tampil' => 'tutup']))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 1)
            ->where('totals.stalled', 0)
            ->where('totals.deals', 0)
            ->where('totals.dealValue', 0)
        );
});

it('applies custom and legacy dates inclusively and keeps totals independent of pagination', function () {
    foreach (range(1, 16) as $day) {
        lead(['entered_at' => sprintf('2026-07-%02d', $day), 'value' => $day * 1_000_000]);
    }
    lead(['entered_at' => '2026-07-16', 'stage' => 'deal']);
    lead(['entered_at' => '2026-07-16', 'channel' => 'tiktok']);
    lead(['entered_at' => '2026-07-17']);

    $dates = ['dari' => '2026-07-01', 'sampai' => '2026-07-16'];
    $this->get(route('leads', $dates + ['periode' => 'khusus', 'tahap' => 'lead', 'channel' => 'instagram', 'page' => 2]))
        ->assertInertia(fn ($page) => $page
            ->where('period.key', 'khusus')
            ->has('rows.data', 1)
            ->where('totals.count', 16)
            ->where('totals.value', 136_000_000)
            ->where('totals.average', 8_500_000)
            ->where('totals.deals', 0)
            ->where('stages.4.count', 1)
        );

    $this->get(route('leads', $dates))->assertInertia(fn ($page) => $page
        ->where('period.key', 'khusus')->where('totals.count', 18));
    $this->get(route('leads', ['periode' => 'bulan-lalu']))->assertInertia(fn ($page) => $page
        ->where('totals.count', 19)->where('totals.deals', 1));
    $this->get(route('leads'))->assertInertia(fn ($page) => $page
        ->where('totals.count', 0)->where('totals.average', null)->where('totals.value', 0));
});

it('serves the board as columns with database totals', function () {
    lead();
    lead(['company' => 'Bumi Artha', 'stage' => 'deal', 'value' => 5_000_000]);

    $this->get(route('leads', ['view' => 'papan', 'tahap' => 'lead']))
        ->assertInertia(fn ($page) => $page
            ->where('rows', null)
            ->has('columns', 5)
            // The stage filter is ignored on the board: every column shows.
            ->where('columns.4.key', 'deal')
            ->where('columns.4.count', 1)
            ->where('columns.4.value', 5_000_000)
            ->has('columns.4.rows', 1)
        );
});

it('stores a lead with its history and first note', function () {
    $this->post(route('leads.store'), [
        'entity' => 'CV',
        'company' => 'Karya Makmur',
        'pic' => 'Budi Santoso',
        'channel' => 'whatsapp',
        'source' => 'Chat langsung',
        'service' => 'Pendampingan pemeriksaan pajak',
        'value' => 25_000_000,
        'stage' => 'kontak',
        'entered_at' => Carbon::today()->subDay()->toDateString(),
        'note' => 'Menanyakan biaya pendampingan.',
        'files' => [UploadedFile::fake()->image('chat.png')],
    ])->assertRedirect();

    $lead = Lead::firstWhere('company', 'Karya Makmur');

    expect($lead->displayName())->toBe('CV Karya Makmur')
        ->and($lead->stage)->toBe('kontak')
        // Kontak is the second stage, so both stages before it are on record.
        ->and($lead->stageEvents)->toHaveCount(2)
        ->and($lead->notes)->toHaveCount(1)
        ->and($lead->attachments)->toHaveCount(1);

    Storage::disk('local')->assertExists($lead->attachments->first()->path);
});

it('creates leads without a business prefix when no entity is supplied', function (array $optional) {
    $this->post(route('leads.store'), $optional + [
        'company' => 'Rumah Mentari', 'pic' => 'Wulan', 'channel' => 'whatsapp',
        'service' => 'PPN', 'stage' => 'lead', 'entered_at' => today()->toDateString(),
    ])->assertSessionHasNoErrors()->assertRedirect();

    $lead = Lead::sole();
    expect($lead->entity)->toBeNull()->and($lead->displayName())->toBe('Rumah Mentari');
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->where('lead.entity', null)->where('lead.company', 'Rumah Mentari'));
    $this->get(route('leads'))->assertInertia(fn ($page) => $page
        ->where('rows.data.0.company', 'Rumah Mentari'));
})->with(['omitted' => [[]], 'cleared' => [['entity' => '']], 'null' => [['entity' => null]]]);

it('can clear an existing prefix and select another without changing the client name', function () {
    $lead = lead();
    $data = $lead->only(['company', 'pic', 'channel', 'service', 'stage'])
        + ['entered_at' => $lead->entered_at->toDateString()];
    $url = route('leads.update', $lead);
    $this->post($url, $data)->assertSessionHasNoErrors();
    expect($lead->refresh()->entity)->toBe('PT');

    $this->post($url, ['entity' => ''] + $data)->assertSessionHasNoErrors();
    $this->get(route('leads.edit', $lead))->assertInertia(fn ($page) => $page
        ->where('lead.entity', null)->where('lead.company', 'Sinar Rejeki'));
    expect($lead->refresh()->displayName())->toBe('Sinar Rejeki');

    $this->post($url, ['entity' => 'CV'] + $data)->assertSessionHasNoErrors();
    expect($lead->refresh()->displayName())->toBe('CV Sinar Rejeki');
    $this->post($url, ['entity' => 'invalid'] + $data)->assertSessionHasErrors('entity');
    expect($lead->refresh()->entity)->toBe('CV');
});

it('allows a lead or active client without a named contact', function (string $stage, array $contact) {
    $this->post(route('leads.store'), $contact + [
        'company' => 'Rumah Mentari', 'channel' => 'whatsapp', 'service' => 'PPN',
        'stage' => $stage, 'entered_at' => today()->toDateString(), 'phone' => '08123456789',
    ])->assertSessionHasNoErrors()->assertRedirect();

    $lead = Lead::sole();
    expect($lead->pic)->toBeNull()->and($lead->phone)->toBe('08123456789');
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->where('lead.pic', null)->where('lead.phone', '08123456789'));
    $this->get(route($stage === 'client' ? 'clients' : 'leads'))->assertInertia(fn ($page) => $page
        ->where('rows.data.0.pic', null));
})->with([
    'omitted' => ['lead', []],
    'blank' => ['lead', ['pic' => '   ']],
    'active client' => ['client', ['pic' => null]],
]);

it('can clear and refill the client contact independently of the team member', function () {
    $lead = lead(['owner' => 'Rani', 'pic_role' => 'Direktur']);
    $url = route('leads.update', $lead);
    $data = $lead->only(['company', 'channel', 'service', 'stage'])
        + ['entered_at' => $lead->entered_at->toDateString()];

    $this->post($url, $data)->assertSessionHasNoErrors();
    expect($lead->refresh()->pic)->toBe('Dewi Wijaya');
    $this->post($url, ['pic' => ''] + $data)->assertSessionHasNoErrors();
    expect($lead->refresh())->pic->toBeNull()->owner->toBe('Rani')->pic_role->toBe('Direktur');
    $this->get(route('leads.edit', $lead))->assertInertia(fn ($page) => $page->where('lead.pic', null));

    $this->post($url, ['pic' => 'Wulan'] + $data)->assertSessionHasNoErrors();
    $this->post($url, ['pic' => str_repeat('A', 81)] + $data)->assertSessionHasErrors('pic');
    expect($lead->refresh()->pic)->toBe('Wulan');
});

it('still requires the core lead fields without requiring a contact name', function () {
    $this->post(route('leads.store'), ['entity' => 'PT'])
        ->assertSessionHasErrors(['company', 'channel', 'service', 'stage', 'entered_at'])
        ->assertSessionDoesntHaveErrors('pic');
});

it('refuses a gated stage move with no document', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'proposal'])
        ->assertSessionHasErrors('files');

    expect($lead->fresh()->stage)->toBe('lead');
});

it('accepts a gated stage move that carries its document', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), [
        'stage' => 'proposal',
        'files' => [UploadedFile::fake()->create('proposal.pdf', 120, 'application/pdf')],
    ])->assertRedirect();

    $lead->refresh();

    expect($lead->stage)->toBe('proposal')
        ->and($lead->stage_changed_at->toDateString())->toBe(Carbon::today()->toDateString())
        ->and($lead->stalled_at->toDateString())
        ->toBe(Carbon::today()->addDays(21)->toDateString())
        ->and($lead->stageEvents->last()->stage)->toBe('proposal')
        ->and($lead->notes->first()->attachments)->toHaveCount(1);
});

it('keeps the lead where it was when the server cannot store its document', function () {
    Exceptions::fake();
    $lead = lead();
    $events = $lead->stageEvents()->count();

    // As on the server: leads/ belongs to another user, so the website cannot
    // create this lead's folder inside it (Watchpost #14).
    $leads = Storage::disk('local')->path('leads');
    mkdir($leads, 0500, true);

    try {
        $this->post(route('leads.stage.store', $lead), [
            'stage' => 'proposal',
            'files' => [UploadedFile::fake()->create('proposal.pdf', 120, 'application/pdf')],
        ])->assertSessionHasErrors(['files' => 'Lampiran tidak bisa disimpan di server. Tim teknis sudah diberi tahu, coba lagi nanti.']);
    } finally {
        chmod($leads, 0700);
    }

    expect($lead->fresh()->stage)->toBe('lead')
        ->and($lead->stageEvents()->count())->toBe($events)
        ->and($lead->notes()->count())->toBe(0)
        ->and($lead->attachments()->count())->toBe(0);

    Exceptions::assertReported(UnableToCreateDirectory::class);
});

it('turns a note down when the lead folder exists but cannot be written', function () {
    Exceptions::fake();
    $lead = lead();

    $folder = Storage::disk('local')->path('leads/'.$lead->id);
    mkdir($folder, 0700, true);
    chmod($folder, 0500);

    try {
        $this->post(route('leads.notes.store', $lead), [
            'body' => 'Kartu nama terlampir.',
            'files' => [UploadedFile::fake()->image('kartu-nama.png')],
        ])->assertSessionHasErrors('files');
    } finally {
        chmod($folder, 0700);
    }

    expect($lead->notes()->count())->toBe(0)
        ->and($lead->attachments()->count())->toBe(0);

    Exceptions::assertReported(UnableToWriteFile::class);
});

it('moves through an ungated stage without a document', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'konsultasi'])
        ->assertRedirect();

    expect($lead->fresh()->stage)->toBe('konsultasi');
});

it('will not move a lead to the stage it is already in', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'lead'])
        ->assertSessionHasErrors('stage');
});

it('takes a note as text, as files, or both — but not empty', function () {
    $lead = lead();

    $this->post(route('leads.notes.store', $lead), ['body' => ''])
        ->assertSessionHasErrors('body');

    $this->post(route('leads.notes.store', $lead), [
        'files' => [UploadedFile::fake()->image('kartu-nama.png')],
    ])->assertRedirect();

    expect($lead->notes()->count())->toBe(1)
        ->and($lead->attachments()->count())->toBe(1);
});

it('previews files from a lead note without exposing a public storage path', function () {
    $lead = lead();
    $this->post(route('leads.notes.store', $lead), [
        'files' => [
            UploadedFile::fake()->create('proposal.pdf', 120, 'application/pdf'),
            UploadedFile::fake()->image('bukti.png'),
        ],
    ])->assertSessionHasNoErrors();

    [$pdf, $image] = $lead->attachments()->orderBy('id')->get();
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->has('notes.0.files', 2)
        ->where('notes.0.files.0.url', $pdf->url())
        ->where('notes.0.files.0.mime', 'application/pdf')
        ->where('notes.0.files.0.available', true)
        ->where('notes.0.files.1.mime', 'image/png')
        ->missing('notes.0.files.0.path'));
    $this->get($pdf->url())->assertOk()
        ->assertHeader('Content-Type', 'application/pdf')
        ->assertHeader('Content-Disposition', 'inline; filename=proposal.pdf')
        ->assertHeader('X-Content-Type-Options', 'nosniff');
    $this->get($image->url())->assertOk()->assertHeader('Content-Type', 'image/png');
    $this->get(route('leads.attachments.show', [lead(), $pdf]))->assertNotFound();

    Storage::disk('local')->delete($pdf->path);
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->where('notes.0.files.0.available', false)
        ->where('notes.0.files.1.available', true));
    $this->get($pdf->url())->assertNotFound();
    auth()->logout();
    $this->get($image->url())->assertRedirect(route('login'));
});

it('rejects unsupported, oversized and excess note files', function () {
    $lead = lead();
    $route = route('leads.notes.store', $lead);
    $this->post($route, ['files' => [UploadedFile::fake()->create('site.html', 1, 'text/html')]])
        ->assertSessionHasErrors('files.0');
    $this->post($route, ['files' => [UploadedFile::fake()->create('proposal.pdf', 10241, 'application/pdf')]])
        ->assertSessionHasErrors('files.0');
    $this->post($route, ['files' => array_fill(0, 11, UploadedFile::fake()->image('bukti.png'))])
        ->assertSessionHasErrors('files');
    expect($lead->notes()->count())->toBe(0);
});

it('schedules a follow-up and records the contact when it is done', function () {
    $lead = lead();

    $this->post(route('leads.follow-ups.store', $lead), [
        'scheduled_for' => Carbon::today()->toDateString(),
        'via' => 'WhatsApp',
        'note' => 'Menanyakan kelanjutan.',
    ])->assertRedirect();

    $followUp = LeadFollowUp::firstOrFail();

    expect($lead->fresh()->last_contact_at->toDateString())
        ->toBe(Carbon::today()->subDays(3)->toDateString());

    $this->patch(route('leads.follow-ups.update', [$lead, $followUp]), ['done' => true])
        ->assertRedirect();

    expect($followUp->fresh()->done)->toBeTrue()
        ->and($lead->fresh()->last_contact_at->toDateString())
        ->toBe(Carbon::today()->toDateString());
});

it('refuses a follow-up scheduled in the past', function () {
    $lead = lead();

    $this->post(route('leads.follow-ups.store', $lead), [
        'scheduled_for' => Carbon::today()->subDay()->toDateString(),
        'via' => 'WhatsApp',
    ])->assertSessionHasErrors('scheduled_for');
});

it('shows a lead with its journey, notes and follow-ups', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak']);

    $this->get(route('leads.show', $lead))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('lead-detail')
            ->where('lead.company', 'PT Sinar Rejeki')
            ->where('lead.stage', 'kontak')
            ->has('timeline', 1)
            ->where('timeline.0.current', true)
        );
});

it('edits a lead and records the move when its stage changes', function () {
    $lead = lead();

    $this->get(route('leads.edit', $lead))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('lead-edit')->where('lead.company', 'Sinar Rejeki'));

    $this->post(route('leads.update', $lead), [
        'entity' => 'PT',
        'company' => 'Sinar Rejeki',
        'pic' => 'Dewi Wijaya',
        'channel' => 'instagram',
        'service' => 'PPN',
        'value' => 60_000_000,
        'stage' => 'konsultasi',
        'entered_at' => $lead->entered_at->toDateString(),
    ])->assertRedirect(route('leads.show', $lead));

    $lead->refresh();

    expect($lead->service)->toBe('PPN')
        ->and($lead->value)->toBe(60_000_000)
        ->and($lead->stage)->toBe('konsultasi')
        ->and($lead->stageEvents->last()->stage)->toBe('konsultasi');
});

it('counts leads for the dashboard from the leads themselves', function () {
    /*
     | The tile counts this month, and the helper enters a lead three days
     | ago, so on the first days of a month every lead here would land in the
     | previous one and the count would read zero. The clock is pinned mid
     | month so the test measures the counting, not the calendar.
     */
    Carbon::setTestNow('2026-08-20');

    lead();
    lead(['company' => 'Bumi Artha', 'stage' => 'client']);
    lead(['company' => 'Nusa Jaya', 'stage' => 'deal', 'stage_changed_at' => Carbon::today()->subDays(9)]);

    $this->get(route('dashboard'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.leads.value', 3)
            ->where('summary.activeClients.value', 1)
            ->where('summary.stalled.value', 1)
            ->where('summary.stalled.worstStage', 'Deal')
            ->has('pipeline', 6)
            ->has('monthlyLeads', 12)
        );

    Carbon::setTestNow();
});

it('loads more cards into one board column on request', function () {
    foreach (range(1, 25) as $i) {
        lead(['company' => 'Client '.$i]);
    }

    $this->get(route('leads', ['view' => 'papan']))
        ->assertInertia(fn ($page) => $page
            ->where('columns.0.count', 25)
            ->has('columns.0.rows', 20)
        );

    $this->get(route('leads', ['view' => 'papan', 'kolom' => 'lead', 'per' => 40]))
        ->assertInertia(fn ($page) => $page
            ->where('columns.0.count', 25)
            ->has('columns.0.rows', 25)
        );
});

it('closes a lead without moving it, and stops its clock', function () {
    $lead = lead(['stage' => 'proposal', 'stage_changed_at' => Carbon::today()->subDays(30)]);

    expect($lead->isStalled())->toBeTrue();

    $this->post(route('leads.closure.store', $lead), [
        'reason' => 'hilang_kontak',
        'note' => 'Tiga kali dihubungi, tidak dibalas.',
    ])->assertRedirect();

    $lead->refresh();

    expect($lead->status)->toBe(Lead::CLOSED)
        // The stage it died at is the whole point of keeping the record.
        ->and($lead->stage)->toBe('proposal')
        ->and($lead->closed_at->toDateString())->toBe(Carbon::today()->toDateString())
        ->and($lead->isStalled())->toBeFalse()
        ->and($lead->daysInStage())->toBe(30);

    // And tomorrow it still says 30, because nobody is ignoring it any more.
    Carbon::setTestNow(Carbon::now()->addDays(5));
    expect($lead->fresh()->daysInStage())->toBe(30);
    Carbon::setTestNow();
});

it('will not close a lead for a reason it does not know', function () {
    $lead = lead();

    $this->post(route('leads.closure.store', $lead), ['reason' => 'bosan'])
        ->assertSessionHasErrors('reason');

    expect($lead->fresh()->status)->toBe(Lead::ACTIVE);
});

it('keeps closed leads off the board and out of the stalled count', function () {
    lead(['stage' => 'deal', 'stage_changed_at' => Carbon::today()->subDays(9)]);
    $dead = lead(['company' => 'Bumi Artha', 'stage' => 'deal', 'stage_changed_at' => Carbon::today()->subDays(9)]);

    expect(Lead::stalled()->count())->toBe(2);

    $this->post(route('leads.closure.store', $dead), ['reason' => 'ditolak']);

    expect(Lead::stalled()->count())->toBe(1);

    $this->get(route('leads'))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 1)
            ->where('closedCount', 1)
            ->where('stages.4.count', 1)
        );

    $this->get(route('leads', ['view' => 'papan']))
        ->assertInertia(fn ($page) => $page->where('columns.4.count', 1));
});

it('keeps archived leads out of active rows, groups, cards and totals even on old links', function () {
    $active = lead(['owner' => 'Ayu']);
    $closed = lead(['owner' => 'Ayu', 'value' => 15_000_000]);
    $this->post(route('leads.closure.store', $closed), ['reason' => 'ditolak'])->assertRedirect();

    $filters = ['pj' => 'Ayu', 'tampil' => 'semua', 'periode' => 'semua', 'q' => 'Sinar'];
    $this->get(route('leads', $filters))->assertInertia(fn ($page) => $page
        ->where('filters.tampil', 'aktif')
        ->where('rows.total', 1)->where('rows.data.0.id', $active->id)
        ->where('totals.value', 40_000_000)->where('closedCount', 1));
    $this->get(route('leads', $filters + ['grup' => 'pj']))->assertInertia(fn ($page) => $page
        ->where('groups.0.count', 1)->where('groups.0.value', 40_000_000)
        ->has('groups.0.rows.data', 1)->where('groups.0.rows.data.0.id', $active->id));
    $this->get(route('leads', $filters + ['view' => 'papan']))->assertInertia(fn ($page) => $page
        ->where('columns.0.count', 1)->where('columns.0.value', 40_000_000)
        ->has('columns.0.rows', 1)->where('columns.0.rows.0.id', $active->id));

    $this->get(route('leads', ['tampil' => 'tutup'] + $filters))->assertInertia(fn ($page) => $page
        ->where('rows.total', 1)->where('rows.data.0.id', $closed->id)
        ->where('totals.value', 15_000_000));

    $this->delete(route('leads.closure.destroy', $closed))->assertRedirect();
    $this->get(route('leads', $filters))->assertInertia(fn ($page) => $page
        ->where('rows.total', 2)->where('totals.value', 55_000_000)->where('closedCount', 0));
});

it('returns to the last available page after closing the only row on the next page', function () {
    foreach (range(1, 5) as $i) {
        lead(['owner' => 'Ayu']);
    }
    $last = lead(['owner' => 'Ayu']);
    lead(['owner' => 'Bayu']);
    $url = route('leads', ['grup' => 'pj', 'bagian' => 'Ayu', 'page' => 2]);
    $this->get($url)->assertInertia(fn ($page) => $page->where('groups.0.rows.data.0.id', $last->id));
    $this->post(route('leads.closure.store', $last), ['reason' => 'ditolak'])->assertRedirect();
    $this->get($url)->assertInertia(fn ($page) => $page
        ->where('groups.0.rows.current', 1)->where('groups.0.rows.last', 1)->where('groups.0.rows.total', 5)
        ->has('groups.0.rows.data', 5)->where('totals.count', 6));
});

it('shows what stopped, filtered by the stage it stopped at', function () {
    $one = lead(['stage' => 'proposal']);
    $two = lead(['company' => 'Bumi Artha', 'stage' => 'kontak']);
    lead(['company' => 'Nusa Jaya']);

    $this->post(route('leads.closure.store', $one), ['reason' => 'ditolak']);
    $this->post(route('leads.closure.store', $two), ['reason' => 'belum_butuh']);

    $this->get(route('leads', ['tampil' => 'tutup']))
        ->assertInertia(fn ($page) => $page
            ->where('totals.count', 2)
            ->where('stages.0.count', 1)
            ->where('stages.1.count', 0)
            ->where('stages.3.count', 0)
            ->where('rows.data.0.status', Lead::CLOSED)
        );

    $this->get(route('leads', ['tampil' => 'tutup', 'tahap' => 'proposal']))
        ->assertInertia(fn ($page) => $page
            ->has('rows.data', 1)
            ->where('rows.data.0.company', 'PT Sinar Rejeki')
            ->where('rows.data.0.closedReason', 'Ditolak')
        );

    // The board is for work in progress, so asking for it falls back to a list.
    $this->get(route('leads', ['tampil' => 'tutup', 'view' => 'papan']))
        ->assertInertia(fn ($page) => $page->where('filters.view', 'tabel')->has('rows'));
});

it('refuses to move or schedule anything on a closed lead', function () {
    $lead = lead();

    $this->post(route('leads.closure.store', $lead), ['reason' => 'ditolak']);

    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak'])
        ->assertStatus(409);

    $this->post(route('leads.follow-ups.store', $lead), [
        'scheduled_for' => Carbon::today()->toDateString(),
        'via' => 'WhatsApp',
    ])->assertStatus(409);

    expect($lead->fresh()->stage)->toBe('lead');
});

it('reopens a lead with its clock starting again from today', function () {
    $lead = lead(['stage' => 'konsultasi', 'stage_changed_at' => Carbon::today()->subDays(90)]);

    $this->post(route('leads.closure.store', $lead), ['reason' => 'belum_butuh']);
    $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();

    $lead->refresh();

    expect($lead->status)->toBe(Lead::ACTIVE)
        ->and($lead->closed_reason)->toBeNull()
        ->and($lead->closed_at)->toBeNull()
        // Parked for three months is not the same as ignored for three months.
        ->and($lead->daysInStage())->toBe(0)
        ->and($lead->isStalled())->toBeFalse()
        ->and($lead->stage)->toBe('konsultasi')
        ->and($lead->stageEvents->last()->stage)->toBe('konsultasi')
        // The closure leaves a trace once its columns are cleared.
        ->and($lead->notes->first()->body)->toContain('belum butuh sekarang');
});

it('archives every closed lead by closure date including older entries and former clients', function () {
    lead();
    $old = lead(['entered_at' => '2025-03-01', 'status' => Lead::CLOSED, 'closed_at' => '2026-07-10', 'closed_reason' => 'ditolak']);
    $recent = lead(['entered_at' => '2025-04-08', 'stage' => 'client', 'status' => Lead::CLOSED, 'closed_at' => '2026-08-19', 'closed_reason' => 'hilang_kontak']);
    lead(['status' => Lead::CLOSED, 'closed_at' => null, 'closed_reason' => null]);

    $this->get(route('leads.archive'))->assertInertia(fn ($page) => $page
        ->component('lead-archive')->where('period.key', 'semua')
        ->where('counts.archivedLeads', 3)->where('counts.leads', 1)
        ->where('reasonCounts.semua', 3)->where('reasonCounts.ditolak', 1)
        ->has('rows', 3)->where('rows.0.id', $recent->id)->where('rows.1.id', $old->id)
        ->where('rows.2.closedAt', null));
    $this->get(route('leads.archive', ['periode' => 'bulan-ini']))->assertInertia(fn ($page) => $page
        ->has('rows', 1)->where('rows.0.id', $recent->id));
});

it('combines archive search and filters and keeps the counts for the other reasons', function () {
    $closed = ['status' => Lead::CLOSED, 'closed_at' => '2026-07-31', 'closed_note' => 'Minta kabar lagi',
        'closed_reason' => 'ditolak', 'owner' => 'Ayu', 'stage' => 'proposal'];
    $match = lead($closed);
    lead(['closed_reason' => 'belum_butuh'] + $closed);
    lead(['owner' => null] + $closed);
    lead(['stage' => 'kontak'] + $closed);
    lead(['closed_at' => '2026-08-01'] + $closed);
    lead(['closed_note' => ''] + $closed);
    lead(['owner' => 'Ayu', 'stage' => 'proposal', 'pic' => 'Minta kabar lagi']);

    $this->get(route('leads.archive', [
        'q' => 'kabar', 'tahap' => 'proposal', 'pj' => 'Ayu', 'alasan' => 'ditolak',
        'periode' => 'khusus', 'dari' => '2026-07-31', 'sampai' => '2026-07-31',
    ]))->assertInertia(fn ($page) => $page
        ->where('reasonCounts.semua', 2)->where('reasonCounts.belum_butuh', 1)
        ->where('pagination.total', 1)->where('rows.0.id', $match->id)
        ->where('rows.0.closedNote', 'Minta kabar lagi'));
    $this->get(route('leads.archive', ['pj' => 'tanpa']))->assertInertia(fn ($page) => $page
        ->has('rows', 1)->where('rows.0.owner', null));
});

it('offers undo once and preserves the closing note and date after restoring the lead', function () {
    $item = lead(['stage' => 'proposal', 'entered_at' => '2025-01-01']);
    $this->post(route('leads.closure.store', $item), ['reason' => 'ditolak', 'note' => 'Memilih vendor lain.'])->assertRedirect();
    $this->withHeaders(inertiaHeaders())->get(route('leads.show', $item))
        ->assertJsonPath('flash.undoLeadClosure', $item->id);
    $this->get(route('leads.archive'))->assertJsonMissingPath('flash.undoLeadClosure')
        ->assertJsonPath('props.rows.0.id', $item->id);

    $this->from(route('leads.archive'))->delete(route('leads.closure.destroy', $item))->assertRedirect(route('leads.archive'));
    $this->delete(route('leads.closure.destroy', $item))->assertRedirect();
    $item->refresh();
    expect($item->status)->toBe(Lead::ACTIVE)
        ->and($item->stage)->toBe('proposal')
        ->and($item->stageEvents)->toHaveCount(1)
        ->and($item->notes)->toHaveCount(1)
        ->and($item->notes->first()->body)->toContain('20 Agustus 2026', 'ditolak', 'Memilih vendor lain.');
    $this->get(route('leads.archive'))->assertJsonPath('props.rows', [])->assertJsonPath('props.counts.archivedLeads', 0);
    $this->get(route('leads', ['view' => 'papan', 'periode' => 'semua']))->assertJsonPath('props.columns.3.rows.0.id', $item->id);
});

it('keeps the last valid archive page after restoring the only lead on page two', function () {
    foreach (range(1, 16) as $i) {
        lead(['status' => Lead::CLOSED, 'closed_at' => '2026-08-10']);
    }

    $url = route('leads.archive', ['page' => 2]);
    $this->get($url)->assertInertia(fn ($page) => $page
        ->where('pagination.current', 2)->where('pagination.total', 16)->has('rows', 1));
    $this->delete(route('leads.closure.destroy', Lead::oldest('id')->first()))->assertRedirect();
    $this->get($url)->assertInertia(fn ($page) => $page
        ->where('pagination.current', 1)->where('pagination.last', 1)->has('rows', 15));
});

it('applies lead module permissions to the archive and to recovery', function (string $level, int $expected) {
    $this->actingAs(User::factory()->create(['access_role' => 'staff']));
    $item = lead(['status' => Lead::CLOSED, 'closed_reason' => 'hilang_kontak']);
    DB::table('role_permissions')->where('role', 'staff')->update([
        'permissions' => json_encode(['leads' => $level], JSON_THROW_ON_ERROR),
    ]);
    $this->get(route('leads.archive'))->assertStatus($expected);
    $this->delete(route('leads.closure.destroy', $item))->assertForbidden();
    expect($item->fresh()->isClosed())->toBeTrue();
})->with([['view', 200], ['off', 403]]);

it('tells the dashboard where leads are being lost', function () {
    $one = lead(['stage' => 'proposal']);
    $two = lead(['company' => 'Bumi Artha', 'stage' => 'proposal']);
    $three = lead(['company' => 'Nusa Jaya', 'stage' => 'kontak']);

    foreach ([$one, $two] as $dead) {
        $this->post(route('leads.closure.store', $dead), ['reason' => 'ditolak']);
    }

    $this->post(route('leads.closure.store', $three), ['reason' => 'hilang_kontak']);

    $this->get(route('dashboard'))
        ->assertInertia(fn ($page) => $page
            ->where('closed.value', 3)
            ->where('closed.worstStage', 'Proposal')
            ->where('closed.worstStageCount', 2)
            ->where('closed.topReason', 'Ditolak')
            // Closed leads no longer count as pipeline.
            ->where('pipeline.3.count', 0)
        );
});

/** Headers for a visit the way Inertia makes one, so the page returns JSON. */
function inertiaHeaders(array $headers = []): array
{
    return [
        'X-Inertia' => 'true',
        'X-Inertia-Version' => Inertia::getVersion(),
        ...$headers,
    ];
}

it('keeps a confirmation alive when a prefetch races the real visit', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak'])
        ->assertRedirect();

    /*
     | Hovering a link after saving fires a prefetch. Rendering a page consumes
     | the flash, so without care the guess eats the confirmation and the user
     | is never told the move happened.
     */
    $this->withHeaders(inertiaHeaders(['Purpose' => 'prefetch']))
        ->get(route('leads.show', $lead))
        ->assertOk();

    $this->withHeaders(inertiaHeaders())
        ->get(route('leads'))
        ->assertOk()
        ->assertJsonPath('flash.toast.message', 'PT Sinar Rejeki pindah ke Kontak')
        ->assertJsonPath('flash.toast.description', 'Sebelumnya di Lead.');
});

it('spends the confirmation on the visit that actually happens', function () {
    $lead = lead();

    $this->post(route('leads.stage.store', $lead), ['stage' => 'kontak']);

    $this->withHeaders(inertiaHeaders())
        ->get(route('leads'))
        ->assertJsonPath('flash.toast.type', 'success');

    // And only once.
    $this->withHeaders(inertiaHeaders())
        ->get(route('leads'))
        ->assertJsonMissingPath('flash.toast');
});

it('still counts the month on the month\'s last day', function () {
    // The trap: a range ending on the bare date drops everything stored that day.
    Carbon::setTestNow(Carbon::parse('2026-08-31 09:00:00'));

    $lead = lead(['entered_at' => Carbon::today(), 'stage_changed_at' => Carbon::today()]);
    $dead = lead(['company' => 'Bumi Artha', 'entered_at' => Carbon::today(), 'stage_changed_at' => Carbon::today()]);

    $this->post(route('leads.closure.store', $dead), ['reason' => 'ditolak']);

    $this->get(route('dashboard'))
        ->assertInertia(fn ($page) => $page
            ->where('summary.leads.value', 2)
            ->where('closed.value', 1)
            ->where('closed.worstStage', 'Lead')
        );

    expect($lead->fresh()->entered_at->toDateString())->toBe('2026-08-31');

    Carbon::setTestNow();
});

it('requires the same evidence on creation, edit and board moves and labels the stored files', function (string $stage) {
    $data = [
        'company' => 'Bukti Karya', 'pic' => 'Nina', 'channel' => 'web', 'service' => 'PPN',
        'stage' => $stage, 'entered_at' => today()->toDateString(),
    ];
    $pdf = fn () => UploadedFile::fake()->create('dokumen.pdf', 50, 'application/pdf');
    $this->post(route('leads.store'), $data)->assertSessionHasErrors('files');
    expect(Lead::count())->toBe(0);
    $this->post(route('leads.store'), $data + ['files' => [$pdf()]])->assertSessionHasNoErrors();
    $created = Lead::sole();
    expect($created->attachments()->sole()->stage)->toBe($stage);

    $this->post(route('leads.update', $created), $data)->assertSessionHasNoErrors();
    expect($created->attachments()->count())->toBe(1);

    $lead = lead();
    $data['company'] = $lead->company;
    $url = route('leads.update', $lead);
    $this->post($url, $data)->assertSessionHasErrors('files');
    $this->post($url, $data + ['files' => ['']])->assertSessionHasErrors('files.0');
    $this->post(route('leads.stage.store', $lead), ['stage' => $stage])->assertSessionHasErrors('files');
    expect($lead->refresh()->stage)->toBe('lead')->and($lead->stageEvents()->count())->toBe(0);
    $this->post($url, $data + ['files' => [$pdf()]])->assertSessionHasNoErrors();
    expect($lead->refresh()->stage)->toBe($stage)
        ->and($lead->stageEvents()->sole()->stage)->toBe($stage)
        ->and($lead->attachments()->sole()->stage)->toBe($stage);
})->with(['proposal', 'deal']);
