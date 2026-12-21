<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Support\Period;
use App\Support\Pipeline;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class LeadArchiveController extends Controller
{
    private const PER_PAGE = 15;

    private const PERIODS = [
        'semua', 'minggu-ini', 'bulan-ini', 'minggu-lalu', 'bulan-lalu', 'kuartal', 'tahun', '30hari', '90hari',
    ];

    public function __invoke(Request $request): Response
    {
        $period = Period::from(
            $request->query('periode'), $request->query('dari'), $request->query('sampai'),
            [...self::PERIODS, 'khusus'], 'semua',
        );
        $q = trim($request->string('q')->toString());
        $pj = $request->string('pj', 'semua')->toString();
        $tahap = $request->query('tahap');
        if (! in_array($tahap, Pipeline::keys(), true)) {
            $tahap = 'semua';
        }
        $alasan = $request->query('alasan', 'semua');
        if (! in_array($alasan, array_keys(Pipeline::closeReasons()), true)) {
            $alasan = 'semua';
        }

        // A closed client also belongs here. Entry dates never restrict this archive.
        $revisit = $request->query('kembali') === 'jatuh-tempo' ? 'jatuh-tempo' : 'semua';
        $query = $revisit === 'semua' ? Lead::closed() : Lead::dueForRevisit();
        if (! $period->isOpen()) {
            $query->whereBetween('closed_at', [$period->from->toDateString(), $period->to->toDateTimeString()]);
        }
        if ($pj === 'tanpa') {
            $query->where(fn ($group) => $group->whereNull('owner')->orWhere('owner', ''));
        } elseif ($pj !== 'semua') {
            $query->where('owner', $pj);
        }
        if ($tahap !== 'semua') {
            $query->where('stage', $tahap);
        }
        if ($q !== '') {
            // The UI displays the entity prefix together with the company name.
            $query->where(function ($match) use ($q) {
                $match->whereAny(['company', 'pic', 'owner', 'closed_note'], 'like', "%{$q}%")
                    ->orWhere(fn ($services) => $services->matchingService("%{$q}%"));
                if (str_contains($q, ' ')) {
                    [$entity, $company] = explode(' ', $q, 2);
                    $match->orWhere(fn ($full) => $full->where('entity', $entity)
                        ->where('company', 'like', trim($company).'%'));
                }
            });
        }

        $counts = (clone $query)->toBase()
            ->selectRaw('closed_reason, count(*) as total')
            ->groupBy('closed_reason')->pluck('total', 'closed_reason')
            ->map(fn ($count) => (int) $count);
        if ($alasan !== 'semua') {
            $query->where('closed_reason', $alasan);
        }

        $total = $alasan === 'semua' ? $counts->sum() : $counts->get($alasan, 0);
        $last = max(1, (int) ceil($total / self::PER_PAGE));
        $page = max(1, min($request->integer('page', 1), $last));
        $rows = $query->orderByDesc('closed_at')->orderByDesc('updated_at')->orderByDesc('id')
            ->forPage($page, self::PER_PAGE)->get();

        return Inertia::render('lead-archive', [
            'filters' => [...compact('q', 'pj', 'tahap', 'alasan'), 'kembali' => $revisit],
            'period' => $period->toArray(),
            'periodOptions' => self::PERIODS,
            'reasonCounts' => ['semua' => $counts->sum(), ...$counts->all()],
            'rows' => $rows->map(fn (Lead $lead) => [
                ...$lead->toRow(), 'closedNote' => $lead->closed_note,
            ])->all(),
            'pagination' => [
                'current' => $page, 'last' => $last, 'total' => $total,
                'from' => $total ? ($page - 1) * self::PER_PAGE + 1 : 0,
                'to' => min($page * self::PER_PAGE, $total),
            ],
        ]);
    }
}
