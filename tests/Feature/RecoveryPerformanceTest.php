<?php

use App\Models\Lead;
use App\Models\LeadRecoveryEvent;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

beforeEach(function () {
    $this->travelTo(Carbon::parse('2026-12-14 16:10:00 UTC')); // 15 December WITA
    config(['services.project_management.url' => null]);
    $this->actingAs(User::factory()->create(['name' => 'Sari', 'access_role' => 'admin']));
    $this->window = ['dari' => '2026-12-01', 'sampai' => '2026-12-10'];
    $this->details = $this->window + ['metrik' => 'leads', 'pemulihan' => 'peluang'];
});

function recoveryLead(string $name, array $overrides = []): Lead
{
    return Lead::create($overrides + [
        'company' => $name, 'owner' => 'Sari', 'stage' => 'kontak',
        'channel' => 'instagram', 'service' => 'Pajak', 'value' => 4_000_000,
        'entered_at' => '2026-10-31', 'stage_changed_at' => '2026-11-01',
        'status' => Lead::CLOSED, 'closed_at' => '2026-12-01', 'closed_reason' => 'belum_butuh',
    ]);
}

it('records dates, actor, contact and previous schedule without re-opening or counting reminders as contacts', function () {
    $lead = recoveryLead('Pesona', ['revisit_on' => '2026-12-10']);
    $this->artisan('followups:remind')->assertSuccessful();
    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.current.contacted', 0));
    $schedule = ['closed_at' => '2026-12-01', 'previous' => '2026-12-10', 'revisit_on' => '2026-12-18'];
    $id = $lead->latestRecoveryEvent->id;
    $data = ['event_id' => $id, 'via' => 'Telepon'];
    $url = route('leads.closure.contact', $lead);
    $this->post($url, ['via' => 'unknown'] + $data)->assertSessionHasErrors('via');
    $this->post($url, $data)->assertSessionHasNoErrors();
    $this->post($url, $data)->assertSessionHasErrors('previous');
    $this->patch(route('leads.closure.revisit', $lead), ['event_id' => $id] + $schedule)->assertSessionHasErrors('previous');
    $this->patch(route('leads.closure.revisit', $lead), $schedule)->assertSessionHasNoErrors();
    expect($lead->refresh()->isClosed())->toBeTrue()
        ->and($lead->last_contact_at->toDateString())->toBe('2026-12-15')
        ->and($lead->recoveryEvents()->orderBy('id')->pluck('kind')->all())->toBe(['closed', 'contacted', 'scheduled'])
        ->and($lead->latestRecoveryEvent->previous_on->toDateString())->toBe('2026-12-10')
        ->and($lead->latestRecoveryEvent->actor)->toBe('Sari');
    $this->getJson(route('report.details', $this->details))->assertOk()
        ->assertJsonPath('rows.0.contacted', '2026-12-15')->assertJsonPath('rows.0.reopened', null)
        ->assertJsonPath('rows.0.history.1.label', 'Dihubungi via Telepon')
        ->assertJsonPath('rows.0.history.2.label', 'Jadwal diubah · 10 Des 2026 → 18 Des 2026');
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->where('history', fn ($h) => collect($h)->where('kind', 'revisit')->count() === 2));
});

it('counts unique postponed leads and only their first qualifying value across multiple cycles', function () {
    $a = recoveryLead('Bintang', ['closed_at' => '2026-12-15']);
    $b = recoveryLead('Pagi', ['closed_at' => '2026-12-15']);
    $c = recoveryLead('Sore', ['closed_at' => '2026-12-15']);
    $this->delete(route('leads.closure.destroy', $a))->assertRedirect();
    $a->refresh()->closeWithReason('belum_butuh', null, null);
    $this->delete(route('leads.closure.destroy', $a))->assertRedirect();
    $a->refresh()->update(['stage' => 'deal', 'value' => 7_000_000]);
    $a->update(['stage' => 'client', 'value' => 25_000_000]);
    $a->closeWithReason('belum_butuh', null, null);
    $this->delete(route('leads.closure.destroy', $a))->assertRedirect();
    $this->delete(route('leads.closure.destroy', $b))->assertRedirect();
    $b->refresh()->closeWithReason('ditolak', null, null);
    $this->delete(route('leads.closure.destroy', $b))->assertRedirect();
    $b->refresh()->update(['stage' => 'deal']);
    $params = ['dari' => '2026-12-15', 'sampai' => '2026-12-15'];
    $this->get(route('report', $params))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.current', ['count' => 3, 'contacted' => 0, 'reopened' => 2, 'signed' => 1, 'value' => 7_000_000, 'rate' => 33.33]));
    $this->getJson(route('report.details', $params + ['pemulihan' => 'berhasil'] + $this->details))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('value', 7_000_000)->assertJsonCount(3, 'rows.0.closures')
        ->assertJsonCount(7, 'rows.0.history')->assertJsonPath('rows.0.id', $a->id);
    $a->delete();
    $this->getJson(route('report.details', $params + $this->details))->assertJsonPath('total', 2);
    $a->restore();
    $this->getJson(route('report.details', $params + $this->details))->assertJsonPath('total', 3);
});

it('compares closure periods with equal observation including later closing and exports only filtered leads', function () {
    $before = recoveryLead('Lampau', ['closed_at' => '2026-11-30']);
    $this->travelTo(Carbon::parse('2026-12-05 04:00 UTC'));
    $this->delete(route('leads.closure.destroy', $before))->assertRedirect();
    $this->travelTo(Carbon::parse('2026-12-06 04:00 UTC'));
    $before->refresh()->update(['stage' => 'deal']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $new = recoveryLead('Terbit', ['closed_at' => '2026-12-10']);
    $this->delete(route('leads.closure.destroy', $new))->assertRedirect();
    $new->refresh()->update(['stage' => 'client']);
    recoveryLead('Awan', ['owner' => 'Dewi']);
    foreach (['ditolak', 'hilang_kontak', null] as $other) {
        recoveryLead('Bukan', ['closed_reason' => $other]);
    }
    recoveryLead('Tanpa tanggal', ['closed_at' => null]);
    recoveryLead('Dihapus')->delete();
    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.current.count', 2)->where('timing.recoveryPerformance.current.rate', 50)
        ->where('timing.recoveryPerformance.previous.count', 1)->where('timing.recoveryPerformance.previous.reopened', 1)
        ->where('timing.recoveryPerformance.previous.signed', 0)->where('timing.recoveryPerformance.previous.rate', 0));
    $this->getJson(route('report.details', ['geser' => -1, 'pemulihan' => 'aktif'] + $this->details))
        ->assertJsonPath('until', '2026-12-05')->assertJsonPath('rows.0.signed', null)->assertJsonCount(2, 'rows.0.history');
    $filter = ['pj' => 'Sari', 'channel' => 'instagram', 'layanan' => 'Pajak'] + $this->details;
    $this->getJson(route('report.details', $filter))->assertJsonPath('total', 1)->assertJsonPath('value', 4_000_000);
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $filter))->assertOk()->streamedContent();
    expect($csv)->toContain('Terbit', '2026-12-15', '4000000', 'Riwayat recovery')->not->toContain('Awan', 'Lampau');
});

it('records a follow-up closure and a confirmed response after reopening, excluding unanswered attempts', function () {
    $lead = recoveryLead('Cerita', ['status' => Lead::ACTIVE, 'closed_at' => null, 'closed_reason' => null]);
    $finish = function (string $outcome, string $action) use ($lead) {
        $item = $lead->followUps()->create(['via' => 'Telepon', 'scheduled_for' => '2026-12-15']);
        $this->patch(route('leads.follow-ups.update', [$lead, $item]), ['done' => true, 'action' => $action, 'outcome' => $outcome, 'result_note' => 'Catatan hasil'])->assertSessionHasNoErrors();
    };
    $finish('belum_butuh', 'close');
    $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();
    $finish('tidak_ada_jawaban', 'finish');
    $finish('tertarik', 'finish');
    $lead->refresh()->update(['stage' => 'deal']);
    expect($lead->recoveryEvents()->orderBy('id')->pluck('kind')->all())->toBe(['closed', 'reopened', 'replied', 'signed']);
    $this->getJson(route('report.details', ['metrik' => 'leads', 'pemulihan' => 'kontak']))->assertJsonPath('total', 1)->assertJsonPath('rows.0.contacted', '2026-12-15');
});

it('guards action and audit permissions and validates metric combinations', function () {
    $lead = recoveryLead('Sakura');
    foreach ([['geser' => -2], ['metrik' => 'signed'], ['pemulihan' => 'x'], ['jenis' => 'konten', 'metrik' => 'planned'], ['hasil' => 'belum'], ['alasan' => 'semua'], ['tindak_lanjut' => 'semua']] as $bad) {
        $this->getJson(route('report.details', $bad + $this->details))->assertUnprocessable();
    }
    $permissions = ['leads' => 'view', 'activity' => 'off', 'reports' => 'view'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], ['permissions' => json_encode($permissions)]);
    $this->actingAs(User::factory()->create(['access_role' => 'staff']));
    $this->post(route('leads.closure.contact', $lead), ['event_id' => $lead->latestRecoveryEvent->id, 'via' => 'WhatsApp'])->assertForbidden();
    $this->getJson(route('report.details', $this->details))->assertOk()->assertJsonPath('rows.0.history.0.actor', null);
    $this->get(route('report.export', ['part' => 'lead'] + $this->details))->assertForbidden();
    expect(LeadRecoveryEvent::count())->toBe(1);
});

it('keeps the funnel nested even when a lead reopens without a recorded contact', function () {
    $idle = recoveryLead('Menunggu');
    $contact = recoveryLead('Kontak saja');
    $opened = recoveryLead('Langsung dibuka');
    $signed = recoveryLead('Berhasil');
    foreach ([$contact, $signed] as $lead) {
        $this->post(route('leads.closure.contact', $lead), [
            'event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        ])->assertSessionHasNoErrors();
    }
    foreach ([$opened, $signed] as $lead) {
        $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();
    }
    $signed->refresh()->update(['stage' => 'deal']);

    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.current.count', 4)
        ->where('timing.recoveryPerformance.current.contacted', 2)
        ->where('timing.recoveryPerformance.engaged.current', 3)
        ->where('timing.recoveryPerformance.current.reopened', 2)
        ->where('timing.recoveryPerformance.current.signed', 1)
        ->where('timing.recoveryPerformance.engaged.previous', 0));

    foreach ([
        'ditindaklanjuti' => [$contact, $opened, $signed],
        'belum-ditindaklanjuti' => [$idle],
        'belum-aktif' => [$contact],
        'belum-berhasil' => [$opened],
        'kontak' => [$contact, $signed],
        'berhasil' => [$signed],
    ] as $filter => $expected) {
        $response = $this->getJson(route('report.details', ['pemulihan' => $filter] + $this->details))
            ->assertOk()->assertJsonPath('total', count($expected));
        expect(array_column($response->json('rows'), 'id'))->toEqualCanonicalizing(array_column($expected, 'id'));
    }
    $csv = $this->get(route('report.export', ['part' => 'lead', 'pemulihan' => 'belum-aktif'] + $this->details))
        ->assertOk()->streamedContent();
    expect($csv)->toContain('Ditindaklanjuti', 'Kontak saja')->not->toContain('Menunggu', 'Langsung dibuka');
});

it('credits each lead once to the owner on its first qualifying closure in each period', function () {
    $lead = recoveryLead('Berpindah', ['closed_at' => '2026-12-15']);
    $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();
    $lead->refresh()->update(['owner' => 'Dewi']);
    $lead->closeWithReason('belum_butuh', null, null);
    $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();
    $lead->refresh()->update(['stage' => 'deal']);
    recoveryLead('Tanpa nama', ['closed_at' => '2026-12-15', 'owner' => null]);
    recoveryLead('Kemarin', ['closed_at' => '2026-12-14', 'owner' => 'Tika']);
    recoveryLead('Lampau', ['closed_at' => '2026-12-14']);
    $period = ['dari' => '2026-12-15', 'sampai' => '2026-12-15'];
    $report = $this->get(route('report', $period))->assertOk()->inertiaProps('timing.recoveryPerformance');
    $owners = collect($report['owners'])->keyBy('name');
    expect($owners)->toHaveCount(3)
        ->and($owners['Sari']['current'])->toMatchArray(['count' => 1, 'signed' => 1, 'value' => 4_000_000, 'rate' => 100])
        ->and($owners['Sari']['previous']['rate'])->toBe(0)
        ->and($owners['Belum ada PJ']['previous'])->toBeNull()
        ->and($owners['Tika']['current'])->toBeNull();
    foreach (['current', 'previous'] as $side) {
        foreach (['count', 'contacted', 'reopened', 'signed', 'value'] as $measure) {
            expect($owners->sum("$side.$measure"))->toBe($report[$side][$measure]);
        }
    }
    $filter = ['pj_pemulihan' => 'Sari'] + $period + $this->details;
    $this->getJson(route('report.details', $filter))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('rows.0.recoveryOwner', 'Sari')->assertJsonPath('rows.0.owner', 'Dewi');
    $this->getJson(route('report.details', ['geser' => -1] + $filter))->assertJsonPath('rows.0.name', 'Lampau');
    $this->getJson(route('report.details', ['pj_pemulihan' => 'Belum ada PJ'] + $filter))->assertJsonPath('rows.0.name', 'Tanpa nama');
    $csv = $this->get(route('report.export', ['part' => 'lead', 'channel' => 'instagram'] + $filter))->assertOk()->streamedContent();
    expect($csv)->toContain('PJ saat penutupan pertama', 'Berpindah', 'Dewi', 'Sari')->not->toContain('Tanpa nama', 'Lampau', 'Kemarin');
    $this->getJson(route('report.details', ['pj' => 'Dewi'] + $filter))->assertUnprocessable();
    unset($filter['pemulihan']);
    $this->getJson(route('report.details', $filter))->assertUnprocessable();
});

it('times first confirmed milestones from closure including zero days and filters the median and CSV', function () {
    $this->travelTo(Carbon::parse('2026-12-01 04:00 UTC'));
    $a = recoveryLead('Sehari');
    $b = recoveryLead('Cerlang', ['channel' => 'web']);
    recoveryLead('Menunggu');
    foreach ([$a, $b] as $i => $lead) {
        $this->travelTo(Carbon::parse('2026-12-01 04:00 UTC')->addDays($i * 3));
        $this->post(route('leads.closure.contact', $lead), [
            'event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        ])->assertSessionHasNoErrors();
        $this->delete(route('leads.closure.destroy', $lead))->assertRedirect();
    }
    $this->travelTo(Carbon::parse('2026-12-05 04:00 UTC'));
    $a->refresh()->update(['stage' => 'deal']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $without = recoveryLead('Tanpa kontak');
    $this->delete(route('leads.closure.destroy', $without))->assertRedirect();
    $result = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing.recoveryPerformance.timing.current');
    expect($result['medians']['kontak'])->toEqual(['count' => 2, 'median' => 1.5])
        ->and($result['medians']['aktif'])->toEqual(['count' => 3, 'median' => 3])
        ->and($result['medians']['berhasil'])->toEqual(['count' => 1, 'median' => 4]);
    $query = ['pemulihan' => 'kontak', 'durasi_pemulihan' => 1] + $this->details;
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('median', 1.5)
        ->assertJsonPath('total', 2)->assertJsonPath('rows.0.duration', 0)->assertJsonPath('rows.0.milestone', '2026-12-01');
    $this->getJson(route('report.details', ['channel' => 'web'] + $query))->assertOk()->assertJsonPath('median', 3);
    $csv = $this->get(route('report.export', ['part' => 'lead', 'channel' => 'web'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Hari hingga kontak', 'Hari hingga berhasil', 'Cerlang')->not->toContain('Sehari', 'Menunggu');
});

it('clips individual histories, conversions and values at inclusive recovery horizons using the first closure', function () {
    $a = recoveryLead('Hari ketujuh');
    $b = recoveryLead('Hari kedelapan');
    $this->travelTo(Carbon::parse('2026-12-04 04:00 UTC'));
    $this->delete(route('leads.closure.destroy', $a))->assertRedirect();
    $a->refresh()->closeWithReason('belum_butuh', null, null);
    $this->travelTo(Carbon::parse('2026-12-08 04:00 UTC'));
    $this->delete(route('leads.closure.destroy', $a))->assertRedirect();
    $a->refresh()->update(['stage' => 'deal']);
    $this->travelTo(Carbon::parse('2026-12-09 04:00 UTC'));
    $this->delete(route('leads.closure.destroy', $b))->assertRedirect();
    $b->refresh()->update(['stage' => 'client']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $cells = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing.recoveryPerformance.timing.current.horizons');
    expect(array_column($cells, 'days'))->toBe([7, 14, 30, 60, 90])
        ->and(array_column($cells, 'rate'))->toBe([50, 100, null, null, null]);
    $query = ['hari_pemulihan' => 7] + $this->details;
    $this->getJson(route('report.details', ['hasil' => 'belum'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('count', 2)->assertJsonPath('conversion', 50)
        ->assertJsonPath('rows.0.name', 'Hari kedelapan')->assertJsonPath('rows.0.signed', null)
        ->assertJsonPath('rows.0.observedThrough', '2026-12-08')->assertJsonCount(1, 'rows.0.history')
        ->assertJsonPath('value', 0);
    $this->getJson(route('report.details', ['hari_pemulihan' => 14] + $query))->assertOk()
        ->assertJsonPath('converted', 2)->assertJsonPath('value', 8_000_000);
    $csv = $this->get(route('report.export', ['part' => 'lead', 'hasil' => 'berhasil'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Hari ketujuh', '2026-12-08', '4000000')->not->toContain('Hari kedelapan', '2026-12-09');
    recoveryLead('Baru ditutup', ['closed_at' => '2026-12-10']);
    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.timing.current.horizons.0.rate', null));
    $this->getJson(route('report.details', $query))->assertUnprocessable();
    $this->getJson(route('report.export', ['part' => 'lead'] + $query))->assertUnprocessable();
});

it('compares origin channels with equal follow-up time and distinguishes missing data from zero', function () {
    $before = recoveryLead('Sebelumnya', ['closed_at' => '2026-11-21']);
    recoveryLead('Dulu saja', ['closed_at' => '2026-11-21', 'channel' => 'tiktok']);
    $this->travelTo(Carbon::parse('2026-11-23 04:00 UTC'));
    $this->delete(route('leads.closure.destroy', $before))->assertRedirect();
    $this->travelTo(Carbon::parse('2026-12-06 04:00 UTC'));
    $before->refresh()->update(['stage' => 'deal']);
    $current = recoveryLead('Kini');
    $this->delete(route('leads.closure.destroy', $current))->assertRedirect();
    $current->refresh()->update(['stage' => 'client']);
    recoveryLead('Lain');
    recoveryLead('Pesan', ['channel' => 'whatsapp']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $result = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing.recoveryPerformance');
    $channels = collect($result['channels'])->keyBy('key');
    expect($channels)->toHaveCount(3)
        ->and($channels['instagram']['current'])->toMatchArray(['count' => 2, 'signed' => 1, 'rate' => 50, 'value' => 4_000_000])
        ->and($channels['instagram']['previous']['rate'])->toBe(0)
        ->and($channels['tiktok']['current'])->toBeNull()
        ->and($channels['whatsapp']['previous'])->toBeNull()
        ->and($result['timing']['previous']['medians']['aktif']['median'])->toBe(2)
        ->and($result['timing']['previous']['medians']['berhasil']['median'])->toBeNull()
        ->and($result['timing']['previous']['horizons'][1]['rate'])->toBe(0);
    $query = ['channel' => 'instagram', 'geser' => -1] + $this->details;
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('until', '2026-12-05')->assertJsonPath('rows.0.signed', null);
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Sebelumnya', 'Instagram')->not->toContain('Dulu saja', 'Kini', '2026-12-06');
});

it('rejects unsupported or conflicting recovery time filters', function () {
    foreach ([
        ['hari_pemulihan' => 5], ['hari_pemulihan' => 7, 'pemulihan' => 'aktif'],
        ['hari_pemulihan' => 7, 'geser' => -2], ['hari_pemulihan' => 7, 'pj_pemulihan' => 'Dewi'],
        ['durasi_pemulihan' => 1], ['durasi_pemulihan' => 1, 'pemulihan' => 'aktif', 'hasil' => 'belum'],
    ] as $bad) {
        $this->getJson(route('report.details', $bad + $this->details))->assertUnprocessable();
    }
    foreach (['hari_pemulihan' => 7, 'durasi_pemulihan' => 1] as $key => $value) {
        $this->getJson(route('report.details', ['metrik' => 'leads', $key => $value]))->assertUnprocessable();
    }
});

it('ranks current recovery actions once per lead across periods, with consistent narrowing and export', function () {
    $old = recoveryLead('Lama', ['closed_at' => '2026-11-14', 'revisit_on' => '2026-12-09', 'value' => 2_000_000]);
    recoveryLead('Prioritas tinggi', ['revisit_on' => '2026-12-14', 'value' => 8_000_000]);
    recoveryLead('Tanggal sama', ['revisit_on' => '2026-12-14']);
    recoveryLead('Hari ini', ['revisit_on' => '2026-12-15', 'channel' => 'web']);
    $called = recoveryLead('Sudah kontak', ['revisit_on' => '2026-12-10']);
    $this->post(route('leads.closure.contact', $called), [
        'event_id' => $called->latestRecoveryEvent->id, 'via' => 'Telepon',
    ])->assertSessionHasNoErrors();
    $active = recoveryLead('Aktif');
    $this->delete(route('leads.closure.destroy', $active))->assertRedirect();
    recoveryLead('Belum dijadwalkan', ['value' => 12_000_000]);
    recoveryLead('Kontak baru', ['last_contact_at' => '2026-11-30']);
    recoveryLead('Kontak lama', ['last_contact_at' => '2026-11-02']);
    recoveryLead('Besok', ['revisit_on' => '2026-12-16']);
    recoveryLead('Dihapus')->delete();
    recoveryLead('Mendatang', ['closed_at' => '2026-12-16']);
    recoveryLead('Ditolak', ['closed_reason' => 'ditolak']);

    $query = ['metrik' => 'leads', 'prioritas' => 'semua'] + $this->window;
    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryPerformance.priorityCount', 9)
        ->where('timing.recoveryPerformance.recommendation', [
            'priority' => 'jatuh-tempo', 'count' => 4, 'value' => 18_000_000, 'overdue' => 3,
        ]));
    $response = $this->getJson(route('report.details', $query))->assertOk()
        ->assertJsonPath('until', '2026-12-15')->assertJsonPath('total', 9)->assertJsonPath('value', 46_000_000)
        ->assertJsonPath('priorities', ['jatuh-tempo' => 4, 'aktif' => 1, 'dihubungi' => 1, 'tanpa-jadwal' => 3])
        ->assertJsonPath('rows.0.id', $old->id)->assertJsonPath('rows.5.contactVia', 'Telepon');
    expect(array_column($response->json('rows'), 'name'))->toBe([
        'Lama', 'Prioritas tinggi', 'Tanggal sama', 'Hari ini', 'Aktif', 'Sudah kontak',
        'Belum dijadwalkan', 'Kontak lama', 'Kontak baru',
    ]);
    $this->getJson(route('report.details', ['urut_prioritas' => 'nilai'] + $query))
        ->assertOk()->assertJsonPath('rows.0.name', 'Belum dijadwalkan');
    $subset = ['cakupan_prioritas' => 'periode', 'prioritas' => 'jatuh-tempo', 'channel' => 'instagram',
        'layanan' => 'Pajak', 'pj' => 'Sari'] + $query;
    $this->getJson(route('report.details', $subset))->assertOk()
        ->assertJsonPath('count', 7)->assertJsonPath('total', 2)->assertJsonPath('value', 12_000_000)
        ->assertJsonPath('priorities.jatuh-tempo', 2);
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $subset))->assertOk()->streamedContent();
    expect($csv)->toContain('Prioritas tinggi', 'Tanggal sama', 'Jatuh tempo', '2026-12-15')
        ->not->toContain('Hari ini', 'Lama', 'Sudah kontak', 'Besok');
});

it('reconciles the live suggestion with each filtered worklist even outside the two reported periods', function () {
    $window = ['dari' => '2026-04-01', 'sampai' => '2026-04-30'];
    $check = function (?string $key, int $remaining) use ($window) {
        $report = $this->get(route('report', $window))->assertOk()->inertiaProps('timing.recoveryPerformance');
        expect($report['current']['count'])->toBe(0)
            ->and($report['previous']['count'])->toBe(0)
            ->and($report['priorityCount'])->toBe($remaining);
        if ($key === null) {
            expect($report['recommendation'])->toBeNull();

            return;
        }
        $details = $this->getJson(route('report.details', $window + ['metrik' => 'leads', 'prioritas' => $key]))->assertOk()->json();
        expect($details['total'])->toBe(1)
            ->and($report['recommendation'])->toBe([
                'priority' => $key, 'count' => $details['total'], 'value' => $details['value'], 'overdue' => 0,
            ]);
    };
    $today = recoveryLead('Hari ini', ['revisit_on' => '2026-12-15']);
    $active = recoveryLead('Aktif', ['value' => 7_000_000]);
    $this->delete(route('leads.closure.destroy', $active))->assertRedirect();
    $contact = recoveryLead('Dihubungi', ['revisit_on' => '2026-12-03', 'value' => 9_000_000]);
    $this->post(route('leads.closure.contact', $contact), [
        'event_id' => $contact->latestRecoveryEvent->id, 'via' => 'Telepon',
    ])->assertSessionHasNoErrors();
    $unscheduled = recoveryLead('Belum dijadwalkan', ['value' => 0]);
    $check('jatuh-tempo', 4);
    $today->update(['revisit_on' => '2026-12-20']);
    $check('aktif', 3);
    $active->followUps()->create(['scheduled_for' => '2026-12-16', 'via' => 'Telepon']);
    $check('dihubungi', 2);
    $contact->refresh()->update(['revisit_on' => '2026-12-22']);
    $check('tanpa-jadwal', 1);
    $unscheduled->delete();
    $check(null, 0);
});

it('checks the latest recovery cycle, removes scheduled or signed leads, and rejects stale scheduling', function () {
    $query = ['metrik' => 'leads', 'prioritas' => 'semua'];
    $active = recoveryLead('Kembali');
    $this->delete(route('leads.closure.destroy', $active))->assertRedirect();
    $active->followUps()->create(['scheduled_for' => '2026-12-12', 'done' => true, 'via' => 'Telepon']);
    $pending = recoveryLead('Ada tugas');
    $this->delete(route('leads.closure.destroy', $pending))->assertRedirect();
    $pending->followUps()->create(['scheduled_for' => '2026-12-14', 'via' => 'Telepon']);
    $won = recoveryLead('Berhasil');
    $this->delete(route('leads.closure.destroy', $won))->assertRedirect();
    $won->refresh()->update(['stage' => 'deal']);
    $other = recoveryLead('Siklus lama');
    $this->delete(route('leads.closure.destroy', $other))->assertRedirect();
    $other->refresh()->closeWithReason('ditolak', null, null);
    $this->delete(route('leads.closure.destroy', $other))->assertRedirect();
    $this->getJson(route('report.details', $query))->assertOk()->assertJsonPath('total', 1)
        ->assertJsonPath('rows.0.id', $active->id)->assertJsonPath('rows.0.priority', 'aktif');
    $schedule = ['via' => 'Telepon', 'scheduled_for' => '2026-12-15', 'recovery_event_id' => $active->refresh()->latestRecoveryEvent->id];
    $url = route('leads.follow-ups.store', $active);
    $this->post($url, ['recovery_event_id' => $other->refresh()->latestRecoveryEvent->id] + $schedule)->assertSessionHasErrors('previous');
    $this->post($url, $schedule)->assertSessionHasNoErrors();
    $this->post($url, ['scheduled_for' => '2026-12-17'] + $schedule)->assertSessionHasErrors('previous');
    expect($active->followUps()->where('done', false)->count())->toBe(1);
    $this->getJson(route('report.details', $query))->assertJsonPath('total', 0);
    $other->refresh()->closeWithReason('belum_butuh', null, null);
    $this->getJson(route('report.details', ['cakupan_prioritas' => 'periode'] + $query + $this->window))->assertJsonPath('total', 0);
    $this->getJson(route('report.details', $query))->assertJsonPath('total', 1)->assertJsonPath('rows.0.priority', 'tanpa-jadwal');
    $this->patch(route('leads.closure.revisit', $other), ['closed_at' => '2026-12-15', 'previous' => null,
        'event_id' => $other->refresh()->latestRecoveryEvent->id, 'revisit_on' => '2026-12-20'])->assertSessionHasNoErrors();
    $this->getJson(route('report.details', $query))->assertJsonPath('total', 0);
});

it('checks priority filters, pagination, and read-only permissions', function () {
    $query = ['metrik' => 'leads', 'prioritas' => 'semua'];
    foreach ([['metrik' => 'signed'], ['prioritas' => 'x'], ['geser' => -1], ['hasil' => 'semua'],
        ['pemulihan' => 'peluang'], ['alasan' => 'semua'], ['urut_prioritas' => 'x'], ['cakupan_prioritas' => 'x'],
        ['tindak_lanjut' => 'semua'], ['jenis' => 'konten', 'metrik' => 'planned']] as $bad) {
        $this->getJson(route('report.details', $bad + $query))->assertUnprocessable();
    }
    $this->getJson(route('report.details', ['metrik' => 'leads', 'urut_prioritas' => 'nilai']))->assertUnprocessable();
    foreach (range(1, 21) as $i) {
        $lead = recoveryLead("Peluang $i");
    }
    $this->getJson(route('report.details', ['page' => 2] + $query))->assertOk()->assertJsonPath('total', 21)
        ->assertJsonCount(1, 'rows')->assertJsonPath('rows.0.name', 'Peluang 21');
    $csv = $this->get(route('report.export', ['part' => 'lead', 'page' => 2] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Peluang 1', 'Peluang 21');
    $permissions = ['leads' => 'view', 'reports' => 'view'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], ['permissions' => json_encode($permissions)]);
    $this->actingAs(User::factory()->create(['access_role' => 'staff']));
    $this->getJson(route('report.details', $query))->assertOk();
    $this->post(route('leads.follow-ups.store', $lead), [])->assertForbidden();
    $this->get(route('report.export', ['part' => 'lead'] + $query))->assertForbidden();
});

function recoverySelection(Lead ...$leads): array
{
    return array_map(fn (Lead $lead) => [
        'id' => $lead->id, 'event_id' => $lead->refresh()->latestRecoveryEvent->id,
        'previous' => $lead->revisit_on?->toDateString(),
    ], $leads);
}

it('schedules only selected priorities and preserves history, owners and separate agenda sources', function () {
    $late = recoveryLead('Lama', ['revisit_on' => '2026-12-10']);
    $contacted = recoveryLead('Sudah kontak');
    $this->post(route('leads.closure.contact', $contacted), [
        'event_id' => $contacted->latestRecoveryEvent->id, 'via' => 'WhatsApp',
    ])->assertSessionHasNoErrors();
    $active = recoveryLead('Kembali');
    $this->delete(route('leads.closure.destroy', $active))->assertRedirect();
    $unselected = recoveryLead('Biarkan');
    $query = ['metrik' => 'leads', 'prioritas' => 'semua'] + $this->window;
    $rows = $this->getJson(route('report.details', $query))->assertOk()->json('rows');
    $payload = ['leads' => array_map(fn ($row) => [
        'id' => $row['id'], 'event_id' => $row['eventId'], 'previous' => $row['revisitOn'],
    ], array_slice($rows, 0, 3)), 'day' => '2026-12-16', 'via' => 'Telepon'];
    $url = route('report.schedule-recovery');
    $this->post($url, $payload)->assertSessionHasNoErrors();
    $event = $late->refresh()->latestRecoveryEvent;
    expect($event->kind)->toBe('scheduled')
        ->and($event->previous_on->toDateString())->toBe('2026-12-10')
        ->and($event->revisit_on->toDateString())->toBe('2026-12-16')
        ->and($event->actor)->toBe('Sari')
        ->and($late->isClosed())->toBeTrue()->and($late->last_contact_at)->toBeNull()
        ->and($contacted->refresh()->latestRecoveryEvent->kind)->toBe('scheduled')
        ->and($active->refresh()->revisit_on)->toBeNull()
        ->and($active->followUps()->sole()->via)->toBe('Telepon')
        ->and($unselected->refresh()->revisit_on)->toBeNull();
    $this->getJson(route('report.details', $query))->assertJsonPath('total', 1)->assertJsonPath('rows.0.id', $unselected->id);
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.upcoming', 2)->where('agenda.counts.followup.upcoming', 1)
        ->where('recovery.unscheduled', 1)->where('recovery.total', 1));
    $this->post($url, $payload)->assertSessionHasErrors('previous');
    expect($active->followUps()->count())->toBe(1)->and($late->recoveryEvents()->count())->toBe(2);
});

it('enforces WITA dates, channel rules and atomic writes for mixed recovery selections', function () {
    $archived = recoveryLead('Arsip');
    $active = recoveryLead('Kembali');
    $this->delete(route('leads.closure.destroy', $active))->assertRedirect();
    $both = ['leads' => recoverySelection($archived, $active)];
    $url = route('report.schedule-recovery');
    $this->post($url, $both + ['day' => '2026-12-15', 'via' => 'Email'])->assertSessionHasErrors('day');
    $this->post($url, $both + ['day' => '2026-12-16'])->assertSessionHasErrors('via');
    $this->post($url, $both + ['day' => '2026-12-16', 'via' => 'unknown'])->assertSessionHasErrors('via');
    expect($archived->refresh()->revisit_on)->toBeNull()->and($archived->recoveryEvents()->count())->toBe(1);
    $one = ['leads' => recoverySelection($active), 'via' => 'Email'];
    $this->post($url, $one + ['day' => '2026-12-14'])->assertSessionHasErrors('day');
    $this->post($url, $one + ['day' => '2026-12-15'])->assertSessionHasNoErrors();
    expect($active->followUps()->sole()->scheduled_for->toDateString())->toBe('2026-12-15');
    $this->post($url, $both + ['day' => '2026-12-18', 'via' => 'Telepon'])->assertSessionHasErrors('previous');
    expect($archived->refresh()->revisit_on)->toBeNull();
    $this->post($url, ['leads' => recoverySelection($archived), 'day' => '2026-12-18'])->assertSessionHasNoErrors();
    expect($archived->refresh()->revisit_on->toDateString())->toBe('2026-12-18');
});

it('rejects stale, missing, unlisted or duplicate leads without changing the other selected lead', function () {
    $url = route('report.schedule-recovery');
    $first = recoveryLead('Pertama');
    $other = recoveryLead('Lain');
    $rows = recoverySelection($first, $other);
    $other->update(['revisit_on' => '2026-12-21']);
    $other->update(['revisit_on' => null]);
    $date = ['day' => '2026-12-28'];
    $this->post($url, ['leads' => $rows] + $date)->assertSessionHasErrors('previous');
    $future = recoveryLead('Nanti', ['revisit_on' => '2026-12-19']);
    $refused = recoveryLead('Ditolak', ['closed_reason' => 'ditolak']);
    foreach ([$future, $refused] as $lead) {
        $this->post($url, ['leads' => recoverySelection($first, $lead)] + $date)->assertSessionHasErrors('previous');
    }
    $rows = recoverySelection($first, $other);
    $other->delete();
    $this->post($url, ['leads' => $rows] + $date)->assertSessionHasErrors('previous');
    $this->post($url, ['leads' => []] + $date)->assertSessionHasErrors('leads');
    $this->post($url, ['leads' => array_fill(0, 21, $rows[0])] + $date)->assertSessionHasErrors('leads');
    $this->post($url, ['leads' => [$rows[0], $rows[0]]] + $date)->assertSessionHasErrors('leads.0.id');
    expect($first->refresh()->revisit_on)->toBeNull()->and($first->recoveryEvents()->count())->toBe(1);
});

it('requires report visibility and lead management independently of export rights', function (string $leads, string $reports, bool $allowed) {
    $lead = recoveryLead('Akses');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], [
        'permissions' => json_encode(['leads' => $leads, 'reports' => $reports] + RolePermissions::defaults('staff')),
    ]);
    $this->actingAs(User::factory()->create(['access_role' => 'staff']));
    $response = $this->post(route('report.schedule-recovery'), [
        'leads' => recoverySelection($lead), 'day' => '2026-12-17',
    ]);
    $allowed ? $response->assertRedirect()->assertSessionHasNoErrors() : $response->assertForbidden();
    expect($lead->refresh()->revisit_on?->toDateString())->toBe($allowed ? '2026-12-17' : null);
})->with([['view', 'manage', false], ['manage', 'off', false], ['manage', 'view', true]]);

it('stores the recovery outcome with a private lead history note and keeps the original result in exports', function () {
    $lead = recoveryLead('Padi', ['revisit_on' => '2026-12-15']);
    $request = ['event_id' => $lead->latestRecoveryEvent->id, 'via' => 'WhatsApp',
        'outcome' => 'minta_waktu', 'action' => 'record', 'result_note' => 'Menunggu arahan internal'];
    $this->post(route('leads.closure.contact', $lead), $request)->assertSessionHasNoErrors();
    $event = $lead->refresh()->latestRecoveryEvent;
    expect($event->outcome)->toBe('minta_waktu')->and($event->actor)->toBe('Sari')
        ->and($lead->last_contact_at->toDateString())->toBe('2026-12-15')
        ->and($lead->isClosed())->toBeTrue()->and($lead->followUps()->count())->toBe(0);
    $this->get(route('leads.show', $lead))->assertInertia(fn ($page) => $page
        ->where('history', fn ($events) => collect($events)->firstWhere('id', 'revisit-'.$event->id)['detail'] === 'Menunggu arahan internal'));
    $this->getJson(route('report.details', $this->details))->assertOk()
        ->assertJsonPath('rows.0.history.1.label', 'Dihubungi via WhatsApp · Minta waktu')
        ->assertDontSee('Menunggu arahan internal');
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $this->details))->assertOk()->streamedContent();
    expect($csv)->toContain('Minta waktu')->not->toContain('Menunggu arahan internal');
    $this->post(route('leads.closure.contact', $lead), $request)->assertSessionHasErrors('previous');
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.today', 0)->where('recovery.contacted', 1));
});

it('reschedules a missed attempt without counting a response or overwriting the last conversation', function () {
    $lead = recoveryLead('Tanpa jawaban', ['revisit_on' => '2026-12-09', 'last_contact_at' => '2026-11-29']);
    $request = ['event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        'outcome' => 'tidak_ada_jawaban', 'action' => 'revisit', 'revisit_on' => '2026-12-17'];
    $this->post(route('leads.closure.contact', $lead), $request)->assertSessionHasNoErrors();
    expect($lead->refresh()->last_contact_at->toDateString())->toBe('2026-11-29')
        ->and($lead->recoveryEvents()->orderBy('id')->pluck('kind')->all())->toBe(['closed', 'attempted', 'scheduled'])
        ->and($lead->latestRecoveryEvent->previous_on->toDateString())->toBe('2026-12-09')
        ->and($lead->latestRecoveryEvent->revisit_on->toDateString())->toBe('2026-12-17');
    $this->getJson(route('report.details', $this->details))->assertJsonPath('rows.0.contacted', null)
        ->assertJsonPath('rows.0.history.1.label', 'Tidak ada jawaban via Telepon');
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.upcoming', 1)->where('recovery.total', 0));
    $this->artisan('followups:remind')->assertSuccessful();
    expect(auth()->user()->notifications()->count())->toBe(0);
    $this->travel(1)->day();
    $this->artisan('followups:remind')->assertSuccessful();
    expect(auth()->user()->notifications()->sole()->data['title'])->toBe('Pengingat hubungi kembali');
    $this->post(route('leads.closure.contact', $lead), ['event_id' => $lead->latestRecoveryEvent->id,
        'action' => 'revisit', 'outcome' => 'minta_waktu', 'revisit_on' => '2026-12-20'] + $request)->assertSessionHasNoErrors();
    expect($lead->refresh()->last_contact_at->toDateString())->toBe('2026-12-16')
        ->and($lead->revisit_on->toDateString())->toBe('2026-12-20');
});

it('reopens from a recorded response and optionally schedules one real follow-up in the same transaction', function (bool $schedule) {
    $lead = recoveryLead('Kembali', ['revisit_on' => '2026-12-14', 'closed_note' => 'Masih persiapan']);
    $url = route('leads.closure.contact', $lead);
    $request = ['event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        'outcome' => 'tertarik', 'action' => $schedule ? 'followup' : 'reopen'];
    if ($schedule) {
        $request += ['next_on' => '2026-12-15', 'next_via' => 'Email'];
    }
    $this->post($url, $request)->assertSessionHasNoErrors();
    $this->post($url, $request)->assertSessionHasErrors('previous');
    expect($lead->refresh()->isClosed())->toBeFalse()->and($lead->revisit_on)->toBeNull()
        ->and($lead->last_contact_at->toDateString())->toBe('2026-12-15')
        ->and($lead->stage_changed_at->toDateString())->toBe('2026-12-15')
        ->and($lead->stageEvents()->sole()->stage)->toBe('kontak')
        ->and($lead->notes()->sole()->body)->toContain('Masih persiapan')
        ->and($lead->recoveryEvents()->orderBy('id')->pluck('kind')->all())->toBe(['closed', 'contacted', 'reopened'])
        ->and($lead->followUps()->count())->toBe((int) $schedule);
    if ($schedule) {
        expect($lead->followUps()->sole()->via)->toBe('Email');
    }
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.followup.today', (int) $schedule)->where('recovery.active', (int) ! $schedule));
    $this->getJson(route('report.details', $this->details))
        ->assertJsonPath('rows.0.contacted', '2026-12-15')->assertJsonPath('rows.0.reopened', '2026-12-15');
})->with([false, true]);

it('ends declined recovery without rewriting the original snapshot or creating a new reminder', function () {
    $lead = recoveryLead('Selesai', ['revisit_on' => '2026-12-07']);
    $this->post(route('leads.closure.contact', $lead), ['event_id' => $lead->latestRecoveryEvent->id,
        'via' => 'Email', 'outcome' => 'ditolak', 'action' => 'decline'])->assertSessionHasNoErrors();
    expect($lead->refresh()->closed_reason)->toBe('ditolak')->and($lead->revisit_on)->toBeNull()
        ->and($lead->isClosed())->toBeTrue()->and($lead->recoveryEvents()->first()->reason)->toBe('belum_butuh')
        ->and($lead->latestRecoveryEvent->kind)->toBe('contacted');
    $this->getJson(route('report.details', $this->details))->assertJsonPath('rows.0.history.1.label', 'Dihubungi via Email · Ditolak');
    $this->get(route('dashboard'))->assertInertia(fn ($page) => $page
        ->where('agenda.counts.recovery.late', 0)->where('recovery.total', 0));
});

it('validates result combinations, WITA dates and rolls back a conflicting follow-up including its reopening', function () {
    $lead = recoveryLead('Konflik', ['revisit_on' => '2026-12-18']);
    $url = route('leads.closure.contact', $lead);
    $base = ['event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Email', 'action' => 'record', 'outcome' => 'tertarik'];
    foreach ([
        ['action' => 'unknown'], ['outcome' => 'unknown'], ['result_note' => str_repeat('x', 501)],
        ['outcome' => 'tidak_ada_jawaban', 'action' => 'reopen'], ['action' => 'decline'],
        ['action' => 'followup'], ['next_on' => '2026-12-17'],
        ['action' => 'followup', 'next_on' => '2026-12-14', 'next_via' => 'Telepon'],
        ['action' => 'revisit', 'revisit_on' => '2026-12-15'],
        ['action' => 'revisit', 'revisit_on' => '2026-12-18'],
    ] as $invalid) {
        $this->postJson($url, $invalid + $base)->assertUnprocessable();
    }
    $lead->followUps()->create(['scheduled_for' => '2026-12-15', 'via' => 'Email']);
    $this->post($url, ['action' => 'followup', 'next_on' => '2026-12-15', 'next_via' => 'Email'] + $base)
        ->assertSessionHasErrors('next_on');
    expect($lead->refresh()->isClosed())->toBeTrue()->and($lead->last_contact_at)->toBeNull()
        ->and($lead->recoveryEvents()->count())->toBe(1)->and($lead->stageEvents()->count())->toBe(0)
        ->and($lead->notes()->count())->toBe(0)->and($lead->followUps()->count())->toBe(1);
});

it('counts each recovery attempt independently of closure date and settles only the preceding appointment', function () {
    $old = ['closed_at' => '2026-10-31'];
    $lead = recoveryLead('Satu lead', $old + ['revisit_on' => '2026-12-02']);
    $this->travelTo(Carbon::parse('2026-12-01 16:01 UTC')); // 2 December WITA
    $this->post(route('leads.closure.contact', $lead), [
        'event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        'outcome' => 'tidak_ada_jawaban', 'action' => 'revisit', 'revisit_on' => '2026-12-04',
    ])->assertSessionHasNoErrors();
    $this->travelTo(Carbon::parse('2026-12-05 04:00 UTC'));
    $this->post(route('leads.closure.contact', $lead), [
        'event_id' => $lead->refresh()->latestRecoveryEvent->id, 'via' => 'WhatsApp',
        'outcome' => 'tertarik', 'action' => 'reopen', 'result_note' => 'Catatan privat',
    ])->assertSessionHasNoErrors();
    $lead->refresh()->latestRecoveryEvent->appendAction($lead, 'replied', 'Telepon');
    $unscheduled = recoveryLead('Kontak lama', $old + ['owner' => 'Rina']);
    $unscheduled->latestRecoveryEvent->appendAction($unscheduled, 'contacted', 'Telepon');
    recoveryLead('Menunggu', $old + ['revisit_on' => '2026-12-05']);
    recoveryLead('Di luar', $old + ['revisit_on' => '2026-12-11']);
    recoveryLead('Dihapus', $old + ['revisit_on' => '2026-12-03'])->delete();
    recoveryLead('Lain', $old + ['closed_reason' => 'ditolak', 'revisit_on' => '2026-12-03']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $result = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing');
    $current = $result['recoveryActivity']['current'];
    expect($result['recoveryPerformance']['current']['count'])->toBe(0)
        ->and($current['attempts'])->toBe(3)
        ->and($current['outcomes'])->toMatchArray(['tertarik' => 1, 'tidak_ada_jawaban' => 1, 'tanpa_hasil' => 1])
        ->and($current['due'])->toBe(3)->and($current['rate'])->toBe(33.33)
        ->and($current['compliance'])->toEqual(['tepat' => 1, 'terlambat' => 1, 'belum' => 1])
        ->and($result['recoveryActivity']['previous']['rate'])->toBeNull();
    $query = ['metrik' => 'leads'] + $this->window;
    $this->getJson(route('report.details', ['kepatuhan' => 'tepat'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.outcome', 'Tidak ada jawaban')
        ->assertJsonPath('rows.0.contacted', '2026-12-02');
    $this->getJson(route('report.details', ['kepatuhan' => 'terlambat'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.date', '2026-12-04')
        ->assertJsonPath('rows.0.contacted', '2026-12-05')->assertDontSee('Catatan privat');
    $filter = ['hasil_kontak' => 'semua', 'pj' => 'Sari', 'layanan' => 'Pajak', 'channel' => 'instagram'] + $query;
    $rows = $this->getJson(route('report.details', $filter))->assertJsonPath('total', 2)->json('rows');
    expect(array_unique(array_column($rows, 'id')))->toHaveCount(1)
        ->and(array_unique(array_column($rows, 'eventId')))->toHaveCount(2);
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $filter))->assertOk()->streamedContent();
    expect($csv)->toContain('Tertarik', 'Tidak ada jawaban', 'WhatsApp')->not->toContain('Rina', 'Catatan privat');
});

it('distinguishes pre-due cancellation from rolling over an already due appointment and respects observation time', function () {
    $this->travelTo(Carbon::parse('2026-11-29 04:00 UTC'));
    $old = ['closed_at' => '2026-11-01'];
    $early = recoveryLead('Lebih awal', $old + ['revisit_on' => '2026-12-01']);
    $early->latestRecoveryEvent->appendAction($early, 'contacted', 'Telepon', 'minta_waktu');
    $before = recoveryLead('Pembanding', $old + ['revisit_on' => '2026-11-30']);
    $later = recoveryLead('Lewat batas', $old + ['revisit_on' => '2026-11-30']);
    $moved = recoveryLead('Pindah', $old + ['revisit_on' => '2026-12-06']);
    $moved->update(['revisit_on' => '2026-12-02']);
    $cancel = recoveryLead('Batal', $old + ['revisit_on' => '2026-12-08']);
    $this->delete(route('leads.closure.destroy', $cancel))->assertRedirect();
    $this->travelTo(Carbon::parse('2026-12-02 04:00 UTC'));
    $moved->update(['revisit_on' => '2026-12-10']);
    $this->travelTo(Carbon::parse('2026-12-05 04:00 UTC'));
    $before->latestRecoveryEvent->appendAction($before, 'contacted', 'Telepon', 'tertarik');
    $this->travelTo(Carbon::parse('2026-12-06 04:00 UTC'));
    $later->latestRecoveryEvent->appendAction($later, 'contacted', 'Telepon', 'tertarik');
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $moved->refresh()->latestRecoveryEvent->appendAction($moved, 'contacted', 'Telepon', 'ditolak');
    $activity = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing.recoveryActivity');
    expect($activity['current']['attempts'])->toBe(2)
        ->and($activity['current']['compliance'])->toEqual(['tepat' => 1, 'terlambat' => 1, 'belum' => 1])
        ->and($activity['previous']['attempts'])->toBe(1)
        ->and($activity['previous']['compliance'])->toEqual(['tepat' => 0, 'terlambat' => 1, 'belum' => 1]);
    $query = ['metrik' => 'leads', 'geser' => -1] + $this->window;
    $this->getJson(route('report.details', ['kepatuhan' => 'belum'] + $query))->assertOk()
        ->assertJsonPath('until', '2026-12-05')->assertJsonPath('rows.0.name', 'Lewat batas')->assertJsonPath('rows.0.contacted', null);
    $csv = $this->get(route('report.export', ['part' => 'lead', 'kepatuhan' => 'terlambat'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('Pembanding', '2026-12-05', '2026-11-30')->not->toContain('Lewat batas', 'Pindah');
    $this->getJson(route('report.details', ['hasil_kontak' => 'minta_waktu'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.name', 'Lebih awal');
});

it('limits both activity windows to elapsed days and keeps full filtered exports behind report permissions', function () {
    $query = ['periode' => 'bulan', 'pada' => '2026-12-01', 'metrik' => 'leads', 'kepatuhan' => 'semua'];
    foreach (range(1, 21) as $n) {
        recoveryLead("Arsip $n", ['revisit_on' => '2026-12-15']);
    }
    recoveryLead('Besok', ['revisit_on' => '2026-12-16']);
    recoveryLead('Sesudah batas', ['closed_at' => '2026-11-02', 'revisit_on' => '2026-11-16']);
    $this->get(route('report', $query))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryActivity.current.due', 21)->where('timing.recoveryActivity.current.rate', 0)
        ->where('timing.recoveryActivity.previous.due', 0));
    $this->getJson(route('report.details', ['page' => 2] + $query))->assertOk()->assertJsonCount(1, 'rows')
        ->assertJsonPath('total', 21)->assertJsonPath('selection', '1–15 Desember 2026');
    $export = route('report.export', ['part' => 'lead', 'page' => 2] + $query);
    expect($this->get($export)->assertOk()->streamedContent())->toContain('Arsip 1', 'Arsip 21')->not->toContain('Besok');
    foreach ([['kepatuhan' => 'x'], ['hasil_kontak' => 'semua'], ['geser' => -2], ['metrik' => 'signed'],
        ['prioritas' => 'semua'], ['pemulihan' => 'kontak'], ['tindak_lanjut' => 'belum'], ['hasil' => 'belum'],
        ['jenis' => 'konten', 'metrik' => 'planned']] as $bad) {
        $this->getJson(route('report.details', $bad + $query))->assertUnprocessable();
    }
    $this->getJson(route('report.details', ['metrik' => 'leads', 'hasil_kontak' => 'invalid']))->assertUnprocessable();
    $permissions = ['leads' => 'view', 'reports' => 'view'] + RolePermissions::defaults('staff');
    DB::table('role_permissions')->updateOrInsert(['role' => 'staff'], ['permissions' => json_encode($permissions)]);
    $this->actingAs(User::factory()->create(['access_role' => 'staff']));
    $this->getJson(route('report.details', $query))->assertOk();
    $this->get($export)->assertForbidden();
});

it('keeps appointments, responses and conversions with their respective recovery owners after transfers', function () {
    $lead = recoveryLead('Berpindah', ['revisit_on' => '2026-12-03']);
    $this->travelTo(Carbon::parse('2026-12-03 03:00 UTC'));
    $lead->update(['owner' => 'Dewi']);
    $this->post(route('leads.closure.contact', $lead), [
        'event_id' => $lead->latestRecoveryEvent->id, 'via' => 'Telepon',
        'outcome' => 'tidak_ada_jawaban', 'action' => 'revisit', 'revisit_on' => '2026-12-05',
    ])->assertSessionHasNoErrors();
    $this->travelTo(Carbon::parse('2026-12-06 03:00 UTC'));
    $this->post(route('leads.closure.contact', $lead), [
        'event_id' => $lead->refresh()->latestRecoveryEvent->id, 'via' => 'WhatsApp',
        'outcome' => 'tertarik', 'action' => 'reopen', 'result_note' => 'Khusus lead',
    ])->assertSessionHasNoErrors();
    $lead->refresh()->update(['stage' => 'deal', 'owner' => 'Bayu']);
    recoveryLead('Belum', ['owner' => 'Dewi', 'revisit_on' => '2026-12-07', 'channel' => 'whatsapp']);
    recoveryLead('Tanpa PJ', ['owner' => null, 'revisit_on' => '2026-12-08']);
    recoveryLead('Di luar', ['owner' => 'Dimas', 'revisit_on' => '2026-12-11']);
    recoveryLead('Hilang', ['owner' => 'Dewi', 'revisit_on' => '2026-12-03'])->delete();
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $timing = $this->get(route('report', $this->window))->assertOk()->inertiaProps('timing');
    $activity = $timing['recoveryActivity'];
    $owners = collect($activity['owners'])->keyBy('name');
    expect($owners)->toHaveCount(3)
        ->and($owners['Sari']['current'])->toMatchArray(['due' => 1, 'onTime' => 1, 'rate' => 100, 'responseRate' => null])
        ->and($owners['Dewi']['current'])->toMatchArray(['due' => 2, 'pending' => 1, 'rate' => 0,
            'attempts' => 2, 'answered' => 1, 'responseRate' => 50])
        ->and($owners['Belum ada PJ']['current']['pending'])->toBe(1)
        ->and(collect($timing['recoveryPerformance']['owners'])->firstWhere('name', 'Sari')['current']['signed'])->toBe(1);
    foreach (['due', 'onTime', 'pending', 'attempts', 'answered'] as $measure) {
        expect($owners->sum("current.$measure"))->toBe($activity['current'][$measure]);
    }
    $query = ['metrik' => 'leads', 'pj_aktivitas' => 'Dewi'] + $this->window;
    $this->getJson(route('report.details', ['kepatuhan' => 'belum'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.name', 'Belum');
    $this->getJson(route('report.details', ['kepatuhan' => 'semua', 'channel' => 'instagram'] + $query))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('rows.0.date', '2026-12-05');
    $this->getJson(route('report.details', ['kepatuhan' => 'tepat', 'pj_aktivitas' => 'Sari'] + $query))
        ->assertOk()->assertJsonPath('rows.0.activityOwner', 'Sari')->assertJsonPath('rows.0.owner', 'Bayu');
    $this->getJson(route('report.details', ['pemulihan' => 'peluang', 'pj_aktivitas' => 'Sari'] + $query))
        ->assertOk()->assertJsonPath('total', 1)->assertJsonPath('converted', 1);
    $filter = ['hasil_kontak' => 'semua', 'layanan' => 'Pajak'] + $query;
    $this->getJson(route('report.details', $filter))->assertOk()->assertJsonPath('total', 2)
        ->assertJsonPath('rows.0.activityOwner', 'Dewi')->assertDontSee('Khusus lead');
    $csv = $this->get(route('report.export', ['part' => 'lead'] + $filter))->assertOk()->streamedContent();
    expect($csv)->toContain('PJ saat kontak', 'Dewi', 'Bayu', 'Tertarik', 'Tidak ada jawaban')->not->toContain('Khusus lead');
});

it('retains previous-only recovery owners and rejects conflicting current and historical PJ filters', function () {
    $this->travelTo(Carbon::parse('2026-11-30 05:00 UTC'));
    $lead = recoveryLead('Lama', ['owner' => 'Tika', 'closed_at' => '2026-11-01', 'revisit_on' => '2026-11-30']);
    $lead->latestRecoveryEvent->appendAction($lead, 'contacted', 'Telepon');
    $lead->update(['owner' => 'Bayu']);
    $this->travelTo(Carbon::parse('2026-12-15 04:00 UTC'));
    $this->get(route('report', $this->window))->assertInertia(fn ($page) => $page
        ->where('timing.recoveryActivity.owners.0.name', 'Tika')
        ->where('timing.recoveryActivity.owners.0.previous.responseRate', 100)
        ->where('timing.recoveryActivity.owners.0.current', null));
    $query = ['metrik' => 'leads', 'pj_aktivitas' => 'Tika', 'geser' => -1] + $this->window;
    $this->getJson(route('report.details', ['hasil_kontak' => 'semua'] + $query))->assertOk()
        ->assertJsonPath('total', 1)->assertJsonPath('rows.0.outcome', 'Hasil belum tercatat');
    $csv = $this->get(route('report.export', ['part' => 'lead', 'kepatuhan' => 'semua'] + $query))->assertOk()->streamedContent();
    expect($csv)->toContain('PJ saat dijadwalkan', 'Tika', 'Bayu', '2026-11-30');
    foreach ([[], ['hasil_kontak' => 'semua', 'pj' => 'Bayu'], ['kepatuhan' => 'tepat', 'pj_aktivitas' => ['Tika']],
        ['pemulihan' => 'peluang', 'pj_pemulihan' => 'Bayu'], ['pemulihan' => 'peluang', 'hari_pemulihan' => 7],
        ['pemulihan' => 'berhasil'], ['prioritas' => 'semua'], ['metrik' => 'planned', 'jenis' => 'konten']] as $bad) {
        $this->getJson(route('report.details', $bad + $query))->assertUnprocessable();
    }
});
