<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use Generator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;

/** A chart selection narrows the rows, never the window used to determine conversion. */
final class ReportDetails
{
    public const PAGE_SIZE = 20;

    /** @param array<string, mixed> $filters */
    public function __construct(
        private readonly Report $period,
        public readonly Report $selection,
        private readonly bool $content,
        private readonly array $filters,
        private readonly ?Carbon $until = null,
    ) {}

    /** @return array<string, mixed> */
    public function page(): array
    {
        $page = (int) ($this->filters['page'] ?? 1);
        $options = ['channel' => [], 'pj' => [], 'layanan' => []];
        $items = [];
        $durations = [];
        $priorities = array_fill_keys(array_keys(ReportRecoveryPriority::LABELS), 0);
        $performance = $this->performance() ? new ConversionSample : null;
        $finished = $late = 0;
        $count = $converted = $matched = $value = 0;
        foreach ($this->rows() as $row) {
            foreach ($row['channels'] as $key => $label) {
                $options['channel'][$key] = $label;
            }
            $options['pj'][$row['owner']] = $row['owner'];
            foreach ($row['services'] as $service) {
                $options['layanan'][$service] = $service;
            }
            if (! $this->matches($row)) {
                continue;
            }
            $count++;
            if (isset($row['priority'])) {
                $priorities[$row['priority']]++;
            }
            if (isset($row['taskId'])) {
                $finished += (int) $row['done'];
                $late += (int) $row['late'];
            }
            $converted += (int) isset($row['signed']);
            // PJ, channel, and service define the denominator. Outcome tabs only change the list.
            $performance?->record($row['days'], $row['value']);
            if (! $this->matchesOutcome($row)) {
                continue;
            }
            if (isset($row['duration'])) {
                $durations[] = $row['duration'];
            }
            $matched++;
            $value += $row['value'] ?? 0;
            if ($matched > ($page - 1) * self::PAGE_SIZE && count($items) < self::PAGE_SIZE) {
                unset($row['services']);
                $items[] = $row;
            }
        }

        foreach ($options as $key => $values) {
            natcasesort($values);
            $options[$key] = array_map(fn ($id, $label) => ['value' => (string) $id, 'label' => $label], array_keys($values), array_values($values));
        }

        return [
            'period' => $this->period->label(),
            ...(isset($this->filters['kepatuhan']) ? ['until' => $this->until?->toDateString()] : []),
            ...(isset($this->filters['prioritas']) ? ['priorities' => $priorities, 'until' => $this->until?->toDateString()] : []),
            ...(isset($this->filters['durasi']) || isset($this->filters['durasi_pemulihan']) ? ['median' => ReportTiming::sample($durations)['median']] : []),
            ...($performance ? ['performance' => $performance->summary()] : []),
            ...(isset($this->filters['durasi']) || isset($this->filters['alasan']) || isset($this->filters['pemulihan']) || $performance ? ['until' => $this->until?->toDateString()] : []),
            ...(isset($this->filters['tindak_lanjut']) ? ['tasks' => [
                'done' => $finished, 'overdue' => $late,
                'rate' => ReportMetrics::conversionRate($finished, $count),
            ]] : []),
            'selection' => $this->selection->label(),
            'options' => $options,
            'count' => $count,
            'converted' => $converted,
            'conversion' => ReportMetrics::conversionRate($converted, $count),
            'value' => $value,
            'total' => $matched,
            'rows' => $items,
            'page' => $page,
            'size' => self::PAGE_SIZE,
        ];
    }

    /** @return Generator<int, array<string, int|string>> */
    public function csv(): Generator
    {
        $rank = 0;
        $origin = $this->filters['asal_konten'] ?? null;
        $source = $origin === null ? [] : [
            'ID konten' => $origin === 'tanpa' ? '' : $origin,
            'Asal konten' => $origin === 'tanpa' ? 'Belum ditautkan' : Content::whereKey($origin)->value('title'),
        ];
        $duration = $this->filters['durasi'] ?? null;
        $horizon = $this->filters['kohor'] ?? null;
        $performance = $this->performance();
        $signingColumn = $horizon ? "Deal / Client Aktif hingga hari ke-$horizon" : 'Deal / Client Aktif dalam periode';
        foreach ($this->rows() as $row) {
            if (! $this->matches($row) || ! $this->matchesOutcome($row)) {
                continue;
            }
            $common = ['Channel' => implode(', ', $row['channels']), 'PJ' => $row['owner'], 'Status kini' => $row['status']];
            if (isset($this->filters['hasil_kontak']) || isset($this->filters['kepatuhan'])) {
                yield [
                    'Perusahaan' => $row['name'], ...$common, 'Layanan' => $row['service'],
                    (isset($row['compliance']) ? 'PJ saat dijadwalkan' : 'PJ saat kontak') => $row['activityOwner'],
                    'Jatuh tempo' => $row['revisitOn'] ?? '', 'Upaya kontak' => $row['contacted'] ?? '',
                    'Via' => $row['via'] ?? '', 'Hasil kontak' => $row['outcome'] ?? '',
                    ...(isset($row['compliance']) ? [
                        'Kepatuhan' => $row['compliance'], 'Perubahan' => $row['change'] ?? '',
                        'Pengamatan hingga' => $this->until?->toDateString() ?? '',
                    ] : []),
                ];

                continue;
            }
            if (isset($row['priority'])) {
                yield [
                    'Urutan' => ++$rank, 'Perusahaan' => $row['name'], ...$common, 'Layanan' => $row['service'],
                    'Prioritas' => ReportRecoveryPriority::LABELS[$row['priority']],
                    'Estimasi nilai (Rp)' => $row['value'], 'Ditutup' => $row['closed'] ?? '',
                    'Kontak terakhir' => $row['lastContact'] ?? '', 'Jadwal hubungi kembali' => $row['revisitOn'] ?? '',
                    'Per tanggal (WITA)' => $this->until?->toDateString() ?? '',
                ];

                continue;
            }
            if (isset($this->filters['pemulihan'])) {
                yield [
                    'Perusahaan' => $row['name'], ...$common, 'Layanan' => $row['service'],
                    'PJ saat penutupan pertama' => $row['recoveryOwner'],
                    'Ditindaklanjuti' => $row['engaged'] ? 'Ya' : 'Belum',
                    'Ditutup karena belum butuh' => implode(', ', $row['closures']),
                    'Kontak tercatat pertama' => $row['contacted'] ?? '',
                    'Dibuka kembali pertama' => $row['reopened'] ?? '',
                    'Deal / Client Aktif pertama' => $row['signed'] ?? '',
                    'Hari hingga kontak' => $row['elapsed']['kontak'] ?? '',
                    'Hari hingga kembali aktif' => $row['elapsed']['aktif'] ?? '',
                    'Hari hingga berhasil' => $row['elapsed']['berhasil'] ?? '',
                    ...(isset($this->filters['hari_pemulihan']) ? ['Batas hari sejak ditutup' => (int) $this->filters['hari_pemulihan']] : []),
                    'Estimasi berhasil (Rp)' => isset($row['signed']) ? $row['value'] : '',
                    'Riwayat recovery' => implode(' | ', array_map(fn ($event) => $event['date'].' '.$event['label'], $row['history'])),
                    'Pengamatan hingga' => $row['observedThrough'],
                ];

                continue;
            }
            if (isset($this->filters['alasan'])) {
                yield [
                    'Tanggal masuk' => $row['date'], 'Perusahaan' => $row['name'], ...$common,
                    'Layanan' => $row['service'], 'Estimasi (Rp)' => $row['value'],
                    'Tahap terakhir' => $row['stage'], 'Tanggal ditutup' => $row['closed'] ?? '',
                    'Alasan tidak lanjut' => $row['reason'],
                    ...(isset($row['recovery']) ? [
                        'Kontak terakhir' => $row['lastContact'] ?? '',
                        'Hubungi kembali' => $row['revisitOn'] ?? '',
                        'Status jadwal' => ReportRecovery::LABELS[$row['recovery']],
                    ] : []),
                    'Pengamatan hingga' => $this->until?->toDateString() ?? '',
                ];

                continue;
            }
            if (isset($row['taskId'])) {
                yield [
                    'Jadwal' => $row['date'], 'Perusahaan' => $row['name'], ...$common,
                    'Layanan' => $row['service'], 'Via' => $row['via'],
                    'Selesai (WITA)' => $row['completed'] ?? '', 'Diselesaikan oleh' => $row['actor'] ?? '',
                    'Hasil' => $row['outcome'] ?? '',
                ];

                continue;
            }
            yield $this->content ? [
                'Jadwal' => $row['date'], 'Judul' => $row['name'], ...$common,
                'Tanggal tayang' => $row['published'] ?? '', 'Terlambat' => $row['late'] ? 'Ya' : 'Tidak',
            ] : [
                'Tanggal masuk' => $row['date'], 'Perusahaan' => $row['name'], ...$source, ...$common,
                'Layanan' => $row['service'], 'Estimasi (Rp)' => $row['value'],
                ...($duration !== null || $performance ? [
                    'Pengamatan hingga' => $this->until?->toDateString() ?? '',
                    'Konversi pertama' => $row['signed'] ?? '',
                ] : [$signingColumn => $row['signed'] ?? '']),
                ...($performance ? ['Estimasi nilai konversi (Rp)' => isset($row['signed']) ? $row['value'] : 0] : []),
                ...($duration !== null ? ['Durasi' => ReportTiming::measures()[$duration]] : []),
                'Durasi (hari)' => $row['duration'] ?? $row['days'] ?? '',
                ...(isset($this->filters['jalur']) ? [
                    'Tahap kini' => $row['stage'],
                    'Hari di tahap' => $row['stageDays'],
                    'Alasan tidak lanjut' => $row['reason'] ?? '',
                ] : []),
            ];
        }
    }

    private function performance(): bool
    {
        return isset($this->filters['performa_channel']) || isset($this->filters['performa_pj']);
    }

    /** @param array<string, mixed> $row */
    private function matches(array $row): bool
    {
        $f = $this->filters;

        return (! isset($f['channel']) || isset($row['channels'][$f['channel']]))
            && (! isset($f['pj']) || $f['pj'] === $row['owner'])
            && (! isset($f['layanan']) || in_array($f['layanan'], $row['services'], true));
    }

    /** @param array<string, mixed> $row */
    private function matchesOutcome(array $row): bool
    {
        if (isset($row['priority'])) {
            return $this->filters['prioritas'] === 'semua' || $this->filters['prioritas'] === $row['priority'];
        }
        if (isset($row['taskId'])) {
            return match ($this->filters['tindak_lanjut']) {
                'selesai' => $row['done'],
                'belum' => ! $row['done'],
                'terlambat' => $row['late'],
                default => true,
            };
        }

        return match ($this->filters['hasil'] ?? 'semua') {
            'berhasil' => isset($row['signed']),
            'belum' => ! isset($row['signed']),
            default => true,
        };
    }

    /** @return Generator<int, array<string, mixed>> */
    private function rows(): Generator
    {
        $range = [$this->selection->start, $this->selection->end];
        $metric = $this->filters['metrik'];

        if ((isset($this->filters['hasil_kontak']) || isset($this->filters['kepatuhan'])) && $this->until) {
            $schedules = isset($this->filters['kepatuhan']);
            $filter = $this->filters['kepatuhan'] ?? $this->filters['hasil_kontak'];
            $labels = ReportRecoveryActivity::outcomes();
            foreach (ReportRecoveryActivity::rows($this->period, $this->until, withLead: true) as $row) {
                if (isset($this->filters['pj_aktivitas']) && $this->filters['pj_aktivitas'] !== $row['activityOwner']) {
                    continue;
                }
                if ($schedules !== isset($row['compliance']) || ($filter !== 'semua' && $filter !== ($row['compliance'] ?? $row['outcome']))) {
                    continue;
                }
                $lead = $row['lead'];
                unset($row['lead']);
                $row['outcome'] = $labels[$row['outcome']] ?? null;
                if ($schedules) {
                    $row['compliance'] = ReportRecoveryActivity::COMPLIANCE[$row['compliance']];
                }
                yield [
                    ...self::identity($lead), ...$row,
                    'status' => $lead->isClosed() ? 'Tidak lanjut' : Pipeline::label($lead->stage),
                ];
            }

            return;
        }

        if (isset($this->filters['prioritas']) && $this->until) {
            $period = isset($this->filters['cakupan_prioritas']) ? $this->period : null;
            foreach (ReportRecoveryPriority::rows($this->until, $period, isset($this->filters['urut_prioritas'])) as $row) {
                $lead = $row['lead'];
                unset($row['lead']);
                yield [...self::identity($lead), ...$row];
            }

            return;
        }

        if ($this->content) {
            $today = DayAgenda::today()->toDateString();
            $pieces = Content::whereBetween('scheduled_for', $range)
                ->select(['id', 'title', 'owner', 'channels', 'scheduled_for', 'published_at', 'status'])
                ->orderByDesc('scheduled_for')->orderByDesc('id');
            foreach ($pieces->cursor() as $piece) {
                $date = $piece->scheduled_for->toDateString();
                $state = ReportMetrics::contentState($piece->status, $date, $today);
                if ($metric !== 'planned' && $metric !== $state) {
                    continue;
                }
                $channels = $piece->channels ?: ['—'];
                yield [
                    'id' => $piece->id, 'name' => $piece->title,
                    'owner' => trim((string) $piece->owner) ?: 'Belum ada PJ',
                    'channels' => array_combine($channels, array_map(ContentPlan::channelLabel(...), $channels)),
                    'date' => $date, 'status' => ContentPlan::label($piece->status),
                    'published' => $state === 'published' ? $piece->published_at?->toDateString() : null,
                    'state' => $state, 'late' => $state === 'late',
                    'delay' => $state === 'late' ? (int) $piece->scheduled_for->diffInDays($today) : null,
                    'services' => [],
                ];
            }

            return;
        }

        if (isset($this->filters['pemulihan']) && $this->until) {
            $horizon = isset($this->filters['hari_pemulihan']) ? (int) $this->filters['hari_pemulihan'] : null;
            foreach (ReportRecoveryPerformance::samples($this->period, $this->until, withHistory: true, horizon: $horizon) as $row) {
                if (isset($this->filters['pj_pemulihan']) && $row['recoveryOwner'] !== $this->filters['pj_pemulihan']) {
                    continue;
                }
                if (ReportRecoveryPerformance::matches($row, $this->filters['pemulihan'])) {
                    if (isset($this->filters['durasi_pemulihan'])) {
                        $metric = $this->filters['pemulihan'];
                        $row['duration'] = $row['elapsed'][$metric];
                        $row['milestone'] = $row[ReportRecoveryTiming::MILESTONES[$metric]];
                    }
                    $lead = $row['lead'];
                    unset($row['lead']);
                    yield [
                        ...self::identity($lead), ...$row, 'date' => $row['closures'][0],
                        'status' => $lead->isClosed() ? 'Tidak lanjut' : Pipeline::label($lead->stage),
                    ];
                }
            }

            return;
        }

        if (isset($this->filters['alasan']) && $this->until) {
            yield from $this->losses($this->filters['alasan'], $this->until);

            return;
        }

        if (isset($this->filters['tindak_lanjut']) && $this->until) {
            yield from $this->followUps($this->until);

            return;
        }

        $date = $metric === 'signed' ? 'first_visit' : 'leads.entered_at';
        $path = $this->filters['jalur'] ?? null;
        $duration = $this->filters['durasi'] ?? null;
        $horizon = $this->filters['kohor'] ?? null;
        $leads = $this->until
            ? Lead::query()->with('stageEvents:id,lead_id,stage,entered_at')
                ->where('leads.entered_at', '<=', $this->until->copy()->endOfDay())
            : ReportMetrics::withFirstSigning($this->period);
        $leads->select(['leads.id', 'entity', 'company', 'owner', 'channel', 'service', 'service_choices', 'value',
            'leads.entered_at', 'stage', 'status', ...($this->until ? [] : ['first_visit'])])
            ->whereBetween($date, $range)
            ->orderByDesc($date)->orderByDesc('leads.id');
        if (isset($this->filters['asal_konten'])) {
            $origin = $this->filters['asal_konten'];
            $leads->where('leads.content_id', $origin === 'tanpa' ? null : (int) $origin);
        }
        if ($path !== null) {
            $leads->addSelect(['stage_changed_at', 'closed_at', 'closed_reason']);
        }
        if (in_array($path, ['aktif', 'mandek', 'berhenti'], true)) {
            $leads->where('stage', $this->filters['tahap']);
            match ($path) {
                'mandek' => $leads->stalled()->where('stage', '!=', Lead::GRADUATED),
                'berhenti' => $leads->closed(),
                default => $leads->active(),
            };
        } elseif (isset($this->filters['tahap'])) {
            // The funnel follows how far a lead has ever progressed, including later moves.
            $stages = array_slice(Pipeline::keys(), Pipeline::index($this->filters['tahap']));
            $leads->where(fn (Builder $q) => $q->whereIn('stage', $stages)
                ->orWhereHas('stageEvents', fn (Builder $events) => $events->whereIn('stage', $stages)));
            if ($path === 'belum') {
                // The gap to the next step includes both open and closed leads.
                $later = array_slice($stages, 1);
                $leads->whereNotIn('stage', $later)
                    ->whereDoesntHave('stageEvents', fn (Builder $events) => $events->whereIn('stage', $later));
            }
        }
        if (isset($this->filters['berhenti'])) {
            $leads->closed();
        }
        if (isset($this->filters['aktif'])) {
            $leads->active()->where('stage', Lead::GRADUATED);
        }

        // Lazy batches eager-load the ordered events without a query per lead.
        foreach ($this->until ? $leads->lazy(500) : $leads->cursor() as $lead) {
            $durationData = [];
            if ($this->until) {
                $days = ReportTiming::durations($lead, $this->until);
                if ($duration !== null && ! isset($days[$duration])) {
                    continue;
                }
                if ($duration !== null) {
                    $durationData['duration'] = $days[$duration];
                }
                $signed = isset($days['closing']) && ($horizon === null || $days['closing'] <= (int) $horizon)
                    ? $lead->entered_at->copy()->addDays($days['closing']) : null;
            } else {
                $signed = $lead->getAttribute('first_visit');
                $signed = $signed === null ? null : Carbon::parse($signed);
            }
            yield [
                ...self::identity($lead),
                'date' => $lead->entered_at->toDateString(), 'signed' => $signed?->toDateString(),
                'days' => $signed && $signed->gte($lead->entered_at) ? (int) $lead->entered_at->diffInDays($signed) : null,
                ...$durationData,
                'status' => $lead->isClosed() ? 'Tidak lanjut' : Pipeline::label($lead->stage),
                ...($path === null ? [] : [
                    'stage' => Pipeline::label($lead->stage),
                    'stageDays' => $lead->daysInStage(),
                    'reason' => $lead->isClosed() ? Pipeline::closeReasonLabel($lead->closed_reason) : null,
                ]),
                'value' => (int) $lead->value,
            ];
        }
    }

    /** @return array<string, mixed> */
    private static function identity(Lead $lead): array
    {
        $services = [];
        foreach ($lead->serviceChoices() as $main => $subs) {
            array_push($services, $main, ...$subs);
        }
        $channel = (string) $lead->channel;

        return [
            'id' => $lead->id, 'name' => trim($lead->entity.' '.$lead->company),
            'owner' => $lead->owner ?: 'Belum ada PJ',
            'channels' => [$channel => Pipeline::channels()[$channel] ?? ContentPlan::channelLabel($channel)],
            'service' => $lead->serviceSummary(), 'services' => $services ?: [$lead->service],
        ];
    }

    /** @return Generator<int, array<string, mixed>> */
    private function losses(string $reason, Carbon $until): Generator
    {
        $labels = ReportLosses::labels();
        $recovery = $this->filters['kembali'] ?? null;
        $leads = Lead::query()->closed()
            ->select(['id', 'entity', 'company', 'owner', 'channel', 'service', 'service_choices',
                'entered_at', 'status', 'closed_at', 'closed_reason', 'stage', 'value'])
            ->whereBetween('entered_at', [$this->period->start, $this->period->end])
            ->where('entered_at', '<=', $until->copy()->endOfDay());

        if ($recovery !== null) {
            // First the oldest due date, then the next appointments, then unscheduled leads.
            $leads->where('closed_reason', 'belum_butuh')->addSelect(['revisit_on', 'last_contact_at'])
                ->with('latestRecoveryEvent')
                ->orderByRaw('CASE WHEN revisit_on IS NULL THEN 1 ELSE 0 END')->orderBy('revisit_on')
                ->orderByDesc('value');
        }
        $leads->orderByDesc('closed_at')->orderByDesc('id');

        foreach ($recovery !== null ? $leads->lazy(500) : $leads->cursor() as $lead) {
            if (isset($this->filters['titik']) && ! in_array($this->filters['kelompok'], ReportLossGroups::keys($lead, $this->filters['titik']), true)) {
                continue;
            }

            $key = ReportLosses::reason($lead, $until);
            if ($key === null || ($reason !== 'semua' && $reason !== $key)) {
                continue;
            }

            $schedule = [];
            if ($recovery !== null) {
                $group = ReportRecovery::group($lead, $until);
                if ($group === null || ($recovery !== 'semua' && $group !== $recovery)) {
                    continue;
                }
                $schedule = [
                    'eventId' => $lead->latestRecoveryEvent?->id,
                    'contactVia' => $lead->latestRecoveryEvent?->via,
                    'recovery' => $group, 'revisitOn' => $lead->revisit_on?->toDateString(),
                    'lastContact' => $lead->last_contact_at?->toDateString(),
                ];
            }

            yield [
                ...self::identity($lead), ...$schedule,
                'date' => $lead->entered_at->toDateString(), 'closed' => $lead->closed_at?->toDateString(),
                'stage' => Pipeline::label($lead->stage), 'status' => 'Tidak lanjut',
                'reason' => $labels[$key], 'value' => (int) $lead->value,
            ];
        }
    }

    /** @return Generator<int, array<string, mixed>> */
    private function followUps(Carbon $through): Generator
    {
        $today = DayAgenda::today()->toDateString();
        $records = ReportTeam::scheduled($this->period, $through)
            ->select(['leads.id', 'entity', 'company', 'owner', 'channel', 'service', 'service_choices',
                'f.id as task_id', 'f.scheduled_for', 'f.via', 'f.done', 'f.completed_at', 'f.completed_by', 'f.outcome'])
            ->orderBy('f.done')->orderBy('f.scheduled_for')->orderBy('f.id');

        foreach ($records->cursor() as $lead) {
            $task = $lead->getAttributes();
            $date = Carbon::parse($task['scheduled_for'])->toDateString();
            $done = (bool) $task['done'];
            $late = ! $done && $date < $today;
            $completed = $done && $task['completed_at']
                ? Carbon::parse($task['completed_at'])->setTimezone('Asia/Makassar')->toDateString() : null;
            yield [
                ...self::identity($lead),
                'taskId' => (int) $task['task_id'], 'via' => $task['via'], 'date' => $date, 'done' => $done, 'late' => $late,
                'status' => $done ? 'Selesai' : ($late ? 'Terlambat' : 'Hari ini'),
                'completed' => $completed, 'actor' => $done ? $task['completed_by'] : null,
                'outcome' => $done && $task['outcome'] ? config('followups.outcomes.'.$task['outcome'].'.label', $task['outcome']) : null,
            ];
        }
    }
}
