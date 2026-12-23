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
    private const PAGE_SIZE = 20;

    /** @param array<string, mixed> $filters */
    public function __construct(
        private readonly Report $period,
        public readonly Report $selection,
        private readonly bool $content,
        private readonly array $filters,
    ) {}

    /** @return array<string, mixed> */
    public function page(): array
    {
        $page = (int) ($this->filters['page'] ?? 1);
        $options = ['channel' => [], 'pj' => [], 'layanan' => []];
        $items = [];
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
            $converted += (int) isset($row['signed']);
            if (! $this->matchesOutcome($row)) {
                continue;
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
        foreach ($this->rows() as $row) {
            if (! $this->matches($row) || ! $this->matchesOutcome($row)) {
                continue;
            }
            $common = ['Channel' => implode(', ', $row['channels']), 'PJ' => $row['owner'], 'Status kini' => $row['status']];
            yield $this->content ? [
                'Jadwal' => $row['date'], 'Judul' => $row['name'], ...$common,
                'Tanggal tayang' => $row['published'] ?? '', 'Terlambat' => $row['late'] ? 'Ya' : 'Tidak',
            ] : [
                'Tanggal masuk' => $row['date'], 'Perusahaan' => $row['name'], ...$common,
                'Layanan' => $row['service'], 'Estimasi (Rp)' => $row['value'],
                'Deal / Client Aktif dalam periode' => $row['signed'] ?? '',
                'Durasi (hari)' => $row['days'] ?? '',
                ...(isset($this->filters['jalur']) ? [
                    'Tahap kini' => $row['stage'],
                    'Hari di tahap' => $row['stageDays'],
                    'Alasan tidak lanjut' => $row['reason'] ?? '',
                ] : []),
            ];
        }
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

        $date = $metric === 'signed' ? 'first_visit' : 'leads.entered_at';
        $path = $this->filters['jalur'] ?? null;
        $leads = ReportMetrics::withFirstSigning($this->period)
            ->select(['leads.id', 'entity', 'company', 'owner', 'channel', 'service', 'service_choices', 'value',
                'leads.entered_at', 'stage', 'status', 'first_visit'])
            ->whereBetween($date, $range)
            ->orderByDesc($date)->orderByDesc('leads.id');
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

        foreach ($leads->cursor() as $lead) {
            $signed = $lead->getAttribute('first_visit');
            $signed = $signed === null ? null : Carbon::parse($signed);
            $services = [];
            foreach ($lead->serviceChoices() as $main => $subs) {
                array_push($services, $main, ...$subs);
            }
            $channel = (string) $lead->channel;
            yield [
                'id' => $lead->id, 'name' => trim($lead->entity.' '.$lead->company),
                'owner' => $lead->owner ?: 'Belum ada PJ',
                'channels' => [$channel => Pipeline::channels()[$channel] ?? ContentPlan::channelLabel($channel)],
                'date' => $lead->entered_at->toDateString(), 'signed' => $signed?->toDateString(),
                'days' => $signed && $signed->gte($lead->entered_at) ? (int) $lead->entered_at->diffInDays($signed) : null,
                'status' => $lead->isClosed() ? 'Tidak lanjut' : Pipeline::label($lead->stage),
                ...($path === null ? [] : [
                    'stage' => Pipeline::label($lead->stage),
                    'stageDays' => $lead->daysInStage(),
                    'reason' => $lead->isClosed() ? Pipeline::closeReasonLabel($lead->closed_reason) : null,
                ]),
                'service' => $lead->serviceSummary(), 'services' => $services ?: [$lead->service],
                'value' => (int) $lead->value,
            ];
        }
    }
}
