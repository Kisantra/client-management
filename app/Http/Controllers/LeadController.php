<?php

namespace App\Http\Controllers;

use App\Http\Requests\LeadRequest;
use App\Models\Content;
use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Models\Letter;
use App\Models\LetterTemplate;
use App\Support\Attachments;
use App\Support\ContentPlan;
use App\Support\Dates;
use App\Support\Period;
use App\Support\Pipeline;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class LeadController extends Controller
{
    /** Rows per page in the table. */
    private const PER_PAGE = 15;

    private const PER_GROUP = 5;

    /** The query string may only select one of these columns. */
    private const GROUP_COLUMNS = [
        'pj' => 'owner',
        'tahap' => 'stage',
        'channel' => 'channel',
        'layanan' => 'service',
    ];

    /** Cards loaded per board column before the column asks for more. */
    private const PER_COLUMN = 20;

    private const PERIODS = [
        'bulan-ini', 'minggu-ini', 'bulan-lalu', 'minggu-lalu', 'kuartal', 'tahun',
        '7hari', '30hari', '90hari', '365hari', 'semua',
    ];

    public function index(Request $request): Response
    {
        $period = $this->entryPeriod($request);
        $filters = $this->filters($request);

        // Stopped leads have no work left, so they only appear in the table.
        if ($filters['tampil'] === 'tutup') {
            $filters['view'] = 'tabel';
            $filters['status'] = 'semua';
        }

        $board = $filters['view'] === 'papan';
        if ($board) {
            $filters['tampil'] = 'aktif';
            $filters['tahap'] = 'semua';
        }

        $unscoped = $this->matching($filters, $period);
        $matching = clone $unscoped;
        if ($filters['status'] === 'mandek') {
            $matching->stalled();
        } elseif ($filters['tampil'] !== 'semua') {
            $matching->where('status', $filters['tampil'] === 'tutup' ? Lead::CLOSED : Lead::ACTIVE);
        }

        // Stage chips retain the other stages' counts when one is selected.
        $stats = $this->stageStats(clone $matching);
        $stages = collect($this->stages())
            ->map(fn (array $stage) => [...$stage, 'count' => (int) ($stats[$stage['key']]->total ?? 0)])
            ->all();

        if ($filters['tahap'] !== 'semua') {
            $matching->where('stage', $filters['tahap']);
            $stats = $stats->only($filters['tahap']);
        }

        $groups = [];
        if (! $board && $filters['grup'] !== 'tanpa') {
            // Count the whole selection before narrowing the row query to the open group.
            $column = self::GROUP_COLUMNS[$filters['grup']];
            $groups = $this->groupTotals(clone $matching, $column);
            $key = $filters['bagian'];
            if (! in_array($key, array_column($groups, 'key'), true)) {
                $key = $groups[0]['key'] ?? null;
            }
            $filters['bagian'] = $key;
            if ($key !== null) {
                $this->constrainGroup($matching, $column, $key);
            }
        } else {
            $filters['bagian'] = null;
        }

        return Inertia::render('leads', [
            'filters' => $filters,
            'period' => $period->toArray(),
            'periodDates' => Dates::range($period->from, $period->to),
            'periodOptions' => self::PERIODS,
            'stages' => $stages,
            'closedCount' => $unscoped->closed()->count(),
            'totals' => $this->totals($stats),
            'groups' => $groups,
            'rows' => $board ? null : $this->page($matching, $filters),
            'columns' => $board ? $this->columns($matching, $filters, $stats) : null,
        ]);
    }

    public function create(Request $request): Response
    {
        $stage = (string) $request->query('tahap', 'lead');

        return Inertia::render('lead-create', [
            'services' => Pipeline::services(),
            'contents' => $this->contents(),
            // The Client page opens the form on the last stage: a client that predates the tool.
            'stage' => in_array($stage, Pipeline::keys(), true) ? $stage : 'lead',
            /* Opened from the letter form because the client was not on the
               books yet: saving goes back there with the new client chosen. */
            'after' => $request->query('lanjut') === 'surat' ? 'surat' : null,
            /* The offer template's name, so the form can offer to open a
               draft of it straight after saving; null when there is none. */
            'offer' => LetterTemplate::offer()?->name,
        ]);
    }

    public function store(LeadRequest $request)
    {
        $saved = DB::transaction(function () use ($request) {
            $lead = Lead::create([
                ...$request->columns(),
                'stage_changed_at' => $request->date('entered_at'),
                'last_contact_at' => $request->date('entered_at'),
            ]);

            /*
             | A lead that starts past the first stage still needs the stages
             | before it on record, or its journey would begin mid-sentence.
             */
            foreach (array_slice(Pipeline::keys(), 0, Pipeline::index($lead->stage) + 1) as $stage) {
                LeadStageEvent::create([
                    'lead_id' => $lead->id,
                    'stage' => $stage,
                    'entered_at' => $lead->entered_at,
                ]);
            }

            $files = $request->file('files', []);
            $body = trim((string) $request->input('note', ''));

            if ($body !== '' || $files !== []) {
                $note = $lead->notes()->create([
                    'author' => $request->user()->name,
                    'body' => $body,
                ]);

                Attachments::store($lead, $files, $note);
            }

            /* "Simpan & buat penawaran": the offer is drafted in the same
               breath, so the lead and its first letter land together. */
            $offer = $request->input('after') === 'penawaran' ? LetterTemplate::offer() : null;
            $letter = $offer ? Letter::draft($offer, $lead, $request->user()) : null;

            return [$lead, $letter];
        });

        [$lead, $letter] = $saved;

        if ($letter !== null) {
            $this->toast(
                $lead->displayName().' tersimpan',
                'Draft '.$letter->template->name.' sudah dibuat. Isi rinciannya, lalu terbitkan — lead pindah ke Proposal saat surat terbit.',
            );

            return to_route('letters.show', $letter);
        }

        $this->toast(
            $lead->displayName().' tersimpan',
            'Masuk ke tahap '.Pipeline::label($lead->stage).'.',
        );

        if ($request->input('after') === 'surat') {
            return to_route('letters.create', ['lead' => $lead->id]);
        }

        return to_route('leads.show', $lead);
    }

    public function show(Lead $lead): Response
    {
        $lead->load(['stageEvents', 'notes.attachments', 'followUps', 'handoff']);

        return Inertia::render('lead-detail', [
            'lead' => [
                ...$lead->toRow(),
                'entity' => $lead->entity,
                'name' => $lead->company,
                'picRole' => $lead->pic_role,
                'phone' => $lead->phone,
                'email' => $lead->email,
                'npwp' => $lead->npwp,
                'address' => $lead->address,
                'city' => $lead->city,
                'office' => $lead->office_lat === null || $lead->office_lng === null
                    ? null
                    : ['lat' => $lead->office_lat, 'lng' => $lead->office_lng],
                'closedNote' => $lead->closed_note,
                'contentId' => $lead->content_id,
                'contract' => $lead->contract(),
            ],
            'timeline' => $this->timeline($lead),
            /* Where the client stands in Project Management, once it went
               over; null for a lead that was never signed. */
            'handoff' => $lead->handoff?->toPanel(),
            'notes' => $lead->notes->map(fn ($note) => [
                'id' => $note->id,
                'author' => $note->author,
                'at' => $note->created_at->toDateString(),
                'body' => $note->body,
                'files' => $note->attachments->map(Attachments::toArray(...))->all(),
            ])->all(),
            'followUps' => $lead->followUps->map(fn ($followUp) => [
                'id' => $followUp->id,
                'at' => $followUp->scheduled_for->toDateString(),
                'via' => $followUp->via,
                'note' => $followUp->note,
                'done' => $followUp->done,
            ])->all(),
            /* What has been written to this lead on the letterhead, newest
               first, so the offer sent last week is one click from the record. */
            'letters' => $lead->letters()
                ->with(['template', 'lead', 'creator'])
                ->orderByDesc('letter_date')
                ->orderByDesc('id')
                ->get()
                ->map->toRow()
                ->all(),
        ]);
    }

    public function edit(Lead $lead): Response
    {
        return Inertia::render('lead-edit', [
            'lead' => [
                'id' => $lead->id,
                'entity' => $lead->entity,
                'company' => $lead->company,
                'pic' => $lead->pic,
                'picRole' => $lead->pic_role,
                'phone' => $lead->phone,
                'email' => $lead->email,
                'npwp' => $lead->npwp,
                'address' => $lead->address,
                'city' => $lead->city,
                'office' => $lead->office_lat === null || $lead->office_lng === null
                    ? null
                    : ['lat' => $lead->office_lat, 'lng' => $lead->office_lng],
                'channel' => $lead->channel,
                'source' => $lead->source,
                'contentId' => $lead->content_id,
                'service' => $lead->service,
                'value' => $lead->value,
                'contractMonths' => $lead->contract_months,
                'contractStart' => $lead->contract_start?->toDateString(),
                'stage' => $lead->stage,
                'owner' => $lead->owner,
                'enteredAt' => $lead->entered_at->toDateString(),
            ],
            'services' => Pipeline::services(),
            'contents' => $this->contents(),
        ]);
    }

    public function update(LeadRequest $request, Lead $lead)
    {
        DB::transaction(function () use ($request, $lead) {
            $moved = $request->input('stage') !== $lead->stage;

            $lead->update([
                ...$request->columns(),
                ...($moved ? ['stage_changed_at' => Carbon::today()] : []),
            ]);

            if ($moved) {
                LeadStageEvent::create([
                    'lead_id' => $lead->id,
                    'stage' => $lead->stage,
                    'entered_at' => Carbon::today(),
                ]);
            }

            $files = $request->file('files', []);

            if ($files !== []) {
                $note = $lead->notes()->create([
                    'author' => $request->user()->name,
                    'body' => '',
                ]);

                Attachments::store($lead, $files, $note);
            }
        });

        $this->toast('Perubahan tersimpan', $lead->displayName().' sudah diperbarui.');

        return to_route('leads.show', $lead);
    }

    /**
     * What is live on each publishing channel, newest first, so the form
     * offers the calendar's own pieces and the chain back to them is a link.
     *
     * @return array<string, array<int, array{id: int, title: string}>>
     */
    private function contents(): array
    {
        $published = Content::published()
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->get(['id', 'title', 'channels']);

        /* A piece cross-posted to three channels is offered under all three:
           the lead came in from one of them, and which one is the question
           this list exists to answer. */
        return collect(ContentPlan::channelKeys())
            ->mapWithKeys(fn (string $channel) => [
                $channel => $published
                    ->filter(fn (Content $content) => in_array($channel, $content->channels ?? [], true))
                    ->map(fn (Content $content) => ['id' => $content->id, 'title' => $content->title])
                    ->values()
                    ->all(),
            ])
            ->all();
    }

    /** The pipeline as this page shows it: every stage before a running client. */
    private function stages(): array
    {
        return array_values(array_filter(
            Pipeline::forClient(),
            fn (array $stage) => $stage['key'] !== Lead::GRADUATED,
        ));
    }

    private function entryPeriod(Request $request): Period
    {
        $key = $request->query('periode');
        $from = $request->query('dari');
        $to = $request->query('sampai');

        // Older links carried only calendar dates, sometimes just one bound.
        if ($key === null && ($from || $to)) {
            $key = 'khusus';
            $from ??= min(Lead::min('entered_at') ?? $to, $to);
            $to ??= Carbon::today()->toDateString();
        }

        return Period::from($key, $from, $to, [...self::PERIODS, 'khusus'], 'bulan-ini');
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        $stages = array_column($this->stages(), 'key');
        $channels = array_keys(Pipeline::channels());
        $sorts = ['lama', 'nilai', 'kontak', 'nama', 'masuk'];

        $tahap = (string) $request->query('tahap', 'semua');
        $channel = (string) $request->query('channel', 'semua');
        $urut = (string) $request->query('urut', 'lama');
        $view = (string) $request->query('view', 'tabel');
        $tampil = (string) $request->query('tampil', 'aktif');
        $kolom = (string) $request->query('kolom', '');
        $pj = $request->query('pj');
        $grup = $request->query('grup');
        $bagian = $request->query('bagian');

        return [
            'tahap' => in_array($tahap, $stages, true) ? $tahap : 'semua',
            'status' => $request->query('status') === 'mandek' ? 'mandek' : 'semua',
            'channel' => in_array($channel, $channels, true) ? $channel : 'semua',
            'pj' => is_string($pj) && trim($pj) !== '' ? trim($pj) : 'semua',
            'grup' => is_string($grup) && isset(self::GROUP_COLUMNS[$grup]) ? $grup : 'tanpa',
            'bagian' => is_string($bagian) ? $bagian : null,
            'q' => trim((string) $request->query('q', '')),
            'urut' => in_array($urut, $sorts, true) ? $urut : 'lama',
            'view' => $view === 'papan' ? 'papan' : 'tabel',
            // Leads still being worked, the ones that stopped, or both.
            'tampil' => in_array($tampil, ['aktif', 'tutup', 'semua'], true) ? $tampil : 'aktif',
            // Which board column has been asked to show more, and how many.
            'kolom' => in_array($kolom, $stages, true) ? $kolom : null,
            'per' => min(max((int) $request->query('per', self::PER_COLUMN), self::PER_COLUMN), 200),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Lead>
     */
    private function matching(array $filters, Period $period): Builder
    {
        return Lead::query()
            ->where('stage', '!=', Lead::GRADUATED)
            ->when($filters['pj'] !== 'semua', fn (Builder $query) => $this->constrainGroup($query, 'owner', $filters['pj']))
            ->when($filters['channel'] !== 'semua', fn ($query) => $query->where('channel', $filters['channel']))
            ->when(! $period->isOpen(), fn ($query) => $query->whereBetween('entered_at', [
                $period->from->toDateString(), $period->to->toDateTimeString(),
            ]))
            ->when($filters['q'], function ($query, $needle) {
                $like = '%'.$needle.'%';

                $query->where(fn ($group) => $group
                    ->where('company', 'like', $like)
                    ->orWhere('pic', 'like', $like)
                    ->orWhere('service', 'like', $like)
                    ->orWhere('source', 'like', $like)
                    ->orWhere('owner', 'like', $like));
            });
    }

    /** @param Builder<Lead> $query */
    private function constrainGroup(Builder $query, string $column, string $key): void
    {
        if ($column === 'owner' && $key === 'tanpa') {
            $query->where(fn (Builder $group) => $group->whereNull('owner')->orWhere('owner', ''));
        } else {
            $query->where($column, $key);
        }
    }

    /**
     * @param  Builder<Lead>  $query
     * @return list<array{key: string, label: string, count: int, value: int}>
     */
    private function groupTotals(Builder $query, string $column): array
    {
        $field = $column === 'owner' ? "coalesce(owner, '')" : $column;
        $order = array_flip(Pipeline::keys());

        return $query->toBase()
            ->selectRaw("$field as group_key, count(*) as total, sum(value) as amount")
            ->groupByRaw($field)
            ->get()
            ->map(function (object $row) use ($column) {
                $name = (string) $row->group_key;

                return [
                    'key' => $name === '' ? 'tanpa' : $name,
                    'label' => match ($column) {
                        'stage' => Pipeline::label($name),
                        'channel' => Pipeline::channels()[$name] ?? $name,
                        'owner' => $name === '' ? 'Tanpa PJ' : $name,
                        default => $name,
                    },
                    'count' => (int) $row->total,
                    'value' => (int) $row->amount,
                ];
            })
            ->sortBy(fn (array $group) => $column === 'stage'
                ? ($order[$group['key']] ?? PHP_INT_MAX)
                : ($group['key'] === 'tanpa' ? 1 : 0).mb_strtolower($group['label']))
            ->values()->all();
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    private function sorted(Builder $query, string $sort): Builder
    {
        return match ($sort) {
            'nilai' => $query->orderByDesc('value'),
            'kontak' => $query->orderBy('last_contact_at'),
            'nama' => $query->orderBy('entity')->orderBy('company'),
            'masuk' => $query->orderByDesc('entered_at')->orderByDesc('id'),
            // Default surfaces the problem first: stalled, then longest waiting.
            default => $query
                ->orderByRaw('case when stalled_at < ? then 0 else 1 end', [Carbon::today()->toDateString()])
                ->orderBy('stage_changed_at'),
        };
    }

    /**
     * @param  Builder<Lead>  $query
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    private function page(Builder $query, array $filters): array
    {
        $page = $this->sorted($query, $filters['urut'])
            ->orderBy('id')
            ->paginate($filters['grup'] === 'tanpa' ? self::PER_PAGE : self::PER_GROUP)
            ->withQueryString();

        return [
            'data' => collect($page->items())->map->toRow()->all(),
            'from' => $page->firstItem() ?? 0,
            'to' => $page->lastItem() ?? 0,
            'total' => $page->total(),
            'current' => $page->currentPage(),
            'last' => $page->lastPage(),
        ];
    }

    /**
     * One aggregate per stage feeds the chips, summary and board before pagination.
     *
     * @param  Builder<Lead>  $matching
     * @return Collection<string, \stdClass>
     */
    private function stageStats(Builder $matching): Collection
    {
        return $matching->toBase()
            ->selectRaw('stage, count(*) as total, sum(value) as value, max(value) as highest')
            ->selectRaw('count(nullif(value, 0)) as estimated')
            ->selectRaw('sum(case when status = ? and stalled_at < ? then 1 else 0 end) as stalled', [
                Lead::ACTIVE, Carbon::today()->toDateString(),
            ])
            ->selectRaw('sum(case when status = ? then 1 else 0 end) as active_count', [Lead::ACTIVE])
            ->selectRaw('sum(case when status = ? then value else 0 end) as active_value', [Lead::ACTIVE])
            ->groupBy('stage')
            ->get()
            ->keyBy('stage');
    }

    /**
     * @param  Collection<string, \stdClass>  $stats
     * @return array<string, int|null>
     */
    private function totals(Collection $stats): array
    {
        $value = $stats->sum(fn (\stdClass $stage) => (int) $stage->value);
        // The form stores an omitted estimate as zero.
        $estimated = (int) $stats->sum('estimated');

        return [
            'count' => (int) $stats->sum('total'),
            'value' => $value,
            'estimated' => $estimated,
            'average' => $estimated ? (int) round($value / $estimated) : null,
            'highest' => (int) $stats->max('highest'),
            'stalled' => (int) $stats->sum('stalled'),
            'deals' => (int) ($stats['deal']->active_count ?? 0),
            'dealValue' => (int) ($stats['deal']->active_value ?? 0),
        ];
    }

    /**
     * @param  Builder<Lead>  $matching
     * @param  array<string, mixed>  $filters
     * @param  Collection<string, \stdClass>  $stats
     * @return array<int, array<string, mixed>>
     */
    private function columns(Builder $matching, array $filters, Collection $stats): array
    {
        return collect($this->stages())
            ->map(function (array $stage) use ($matching, $filters, $stats) {
                $limit = $filters['kolom'] === $stage['key'] ? $filters['per'] : self::PER_COLUMN;

                $rows = $this->sorted(
                    (clone $matching)->where('stage', $stage['key']),
                    $filters['urut'],
                )->limit($limit)->get();

                $stat = $stats[$stage['key']] ?? null;

                return [
                    ...$stage,
                    'count' => (int) ($stat->total ?? 0),
                    'stalled' => (int) ($stat->stalled ?? 0),
                    'value' => (int) ($stat->value ?? 0),
                    'rows' => $rows->map->toRow()->all(),
                ];
            })
            ->all();
    }

    /**
     * The lead's journey, read from the stage moves themselves.
     *
     * Each step lasts until the next one starts; the one still open is measured
     * against today, so it keeps counting while nobody touches the record — or
     * against the day the lead closed, where the story ends.
     */
    private function timeline(Lead $lead): array
    {
        $events = $lead->stageEvents;
        $today = $lead->closed_at ?? Carbon::today();

        return $events->map(function (LeadStageEvent $event, int $index) use ($events, $today) {
            $next = $events[$index + 1] ?? null;
            $ends = $next?->entered_at ?? $today;

            return [
                'key' => $event->stage,
                'label' => Pipeline::label($event->stage),
                'enteredAt' => $event->entered_at->toDateString(),
                'days' => (int) $event->entered_at->startOfDay()->diffInDays($ends),
                'current' => $next === null,
            ];
        })->all();
    }
}
