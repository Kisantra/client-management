<?php

namespace App\Http\Controllers;

use App\Http\Requests\LeadRequest;
use App\Models\Content;
use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Models\Letter;
use App\Models\LetterTemplate;
use App\Notifications\LeadAssigned;
use App\Support\Attachments;
use App\Support\ContentPlan;
use App\Support\Dates;
use App\Support\DayAgenda;
use App\Support\LeadHistory;
use App\Support\Period;
use App\Support\Pipeline;
use App\Support\RolePermissions;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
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
        // Start staff on their own work. They can still select another team member.
        $user = $request->user();
        $defaultPj = $user->access_role === 'staff' ? $user->name : 'semua';
        $filters = $this->filters($request, $defaultPj);

        // Only the explicit archive may query stopped leads.
        $archive = $filters['tampil'] === 'tutup';
        if ($archive) {
            $filters['view'] = 'tabel';
            $filters['status'] = 'semua';
        }

        $board = $filters['view'] === 'papan';
        if ($board) {
            $filters['tahap'] = 'semua';
        }

        $mine = $user->access_role === 'staff' && $filters['pj'] === $user->name;
        $unscoped = $this->matching($filters, $period, $mine ? $user->id : null);
        $active = match ($filters['status']) {
            'mandek' => (clone $unscoped)->stalled(),
            'tanpa-follow-up' => (clone $unscoped)->withoutNextFollowUp(),
            default => (clone $unscoped)->active(),
        };
        $closed = (clone $unscoped)->closed();

        // Stage chips always return to the active pipeline, including from the archive.
        $activeStats = $this->stageStats(clone $active);
        $stages = collect($this->stages())
            ->map(fn (array $stage) => [...$stage, 'count' => (int) ($activeStats[$stage['key']]->total ?? 0)])
            ->all();

        $matching = $archive ? clone $closed : $active;
        $stats = $archive ? $this->stageStats(clone $matching) : $activeStats;
        if ($filters['tahap'] !== 'semua') {
            $matching->where('stage', $filters['tahap']);
            $stats = $stats->only($filters['tahap']);
        }

        $totals = $this->totals($stats);
        $grouped = ! $board && $filters['grup'] !== 'tanpa';

        return Inertia::render('leads', [
            'defaultPj' => $defaultPj,
            'filters' => $filters,
            'period' => $period->toArray(),
            'periodDates' => Dates::range($period->from, $period->to),
            'periodOptions' => self::PERIODS,
            'stages' => $stages,
            'closedCount' => $closed->count(),
            'totals' => $totals,
            'groups' => $grouped ? $this->groups($matching, $filters, $request) : [],
            'rows' => $board || $grouped ? null : $this->page($matching, $filters, $totals['count']),
            'columns' => $board ? $this->columns($matching, $filters, $stats) : null,
        ]);
    }

    public function create(Request $request): Response
    {
        $stage = (string) $request->query('tahap', 'lead');

        return Inertia::render('lead-create', [
            'services' => Pipeline::serviceCatalog(),
            'contents' => $this->contents(),
            // The Client page opens the form on the last stage: a client that predates the tool.
            'stage' => in_array($stage, Pipeline::keys(), true) ? $stage : 'lead',
            /* Opened from the letter form because the client was not on the
               books yet: saving goes back there with the new client chosen. */
            'after' => RolePermissions::manages('letters') && $request->query('lanjut') === 'surat' ? 'surat' : null,
            /* The offer template's name, so the form can offer to open a
               draft of it straight after saving; null when there is none. */
            'offer' => RolePermissions::manages('letters') ? LetterTemplate::offer()?->name : null,
        ]);
    }

    public function store(LeadRequest $request): RedirectResponse
    {
        $saved = DB::transaction(function () use ($request) {
            $request->checkDuplicates();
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

                Attachments::store($lead, $files, $note, Pipeline::requirement($lead->stage) ? $lead->stage : null);
            }

            /* "Simpan & buat penawaran": the offer is drafted in the same
               breath, so the lead and its first letter land together. */
            $offer = $request->input('after') === 'penawaran' ? LetterTemplate::offer() : null;
            $letter = $offer ? Letter::draft($offer, $lead, $request->user()) : null;

            return [$lead, $letter];
        });

        [$lead, $letter] = $saved;
        LeadAssigned::send($lead, $request->user());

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
        $lead->load([
            'stageEvents', 'followUps', 'handoff',
            'notes.attachments' => fn ($files) => $files->where('lead_id', $lead->id),
            'attachments' => fn ($files) => $files->whereNull('lead_note_id'),
        ]);
        $letters = RolePermissions::visible('letters') ? $lead->letters()
            ->with([
                'template', 'creator',
                'requestedDocuments' => fn ($items) => $items->whereNotNull('received_at')->with('receiver:id,name'),
            ])
            ->orderByDesc('letter_date')
            ->orderByDesc('id')
            ->get() : collect();

        return Inertia::render('lead-detail', [
            'lead' => [
                ...$lead->toRow(),
                'serviceChoices' => $lead->serviceChoices(),
                'entity' => $lead->entity,
                'name' => $lead->company,
                'picRole' => $lead->pic_role,
                'phone' => $lead->phone,
                'email' => $lead->email,
                'npwp' => $lead->npwp,
                'address' => $lead->address,
                'city' => $lead->city,
                'officePrecision' => $lead->office_precision,
                'office' => $lead->office_lat === null || $lead->office_lng === null
                    ? null
                    : ['lat' => $lead->office_lat, 'lng' => $lead->office_lng],
                'closedNote' => $lead->closed_note,
                'contentId' => RolePermissions::visible('content') ? $lead->content_id : null,
                'contract' => $lead->contract(),
            ],
            'timeline' => $this->timeline($lead),
            'history' => LeadHistory::forLead($lead, $letters),
            /* Where the client stands in Project Management, once it went
               over; null for a lead that was never signed. */
            'handoff' => $lead->handoff?->toPanel(),
            'notes' => $lead->notes->map(fn ($note) => [
                'id' => $note->id,
                'author' => $note->author,
                'at' => $note->created_at?->copy()->setTimezone('Asia/Makassar')->toDateString(),
                'body' => $note->body,
                'files' => $note->attachments->map(Attachments::toArray(...))->all(),
            ])->all(),
            'followUps' => $lead->followUps->map(fn ($followUp) => [
                'id' => $followUp->id,
                'at' => $followUp->scheduled_for->toDateString(),
                'via' => $followUp->via,
                'note' => $followUp->note,
                'done' => $followUp->done,
                'outcome' => $followUp->outcomeLabel(),
                'resultNote' => $followUp->result_note,
                'completedBy' => $followUp->completed_by,
                'completedOn' => $followUp->completed_at?->setTimezone('Asia/Makassar')->toDateString(),
            ])->all(),
            /* What has been written to this lead on the letterhead, newest
               first, so the offer sent last week is one click from the record. */
            'letters' => $letters->map(fn ($letter) => $letter->setRelation('lead', $lead)->toRow())->all(),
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
                'officePrecision' => $lead->office_precision,
                'office' => $lead->office_lat === null || $lead->office_lng === null
                    ? null
                    : ['lat' => $lead->office_lat, 'lng' => $lead->office_lng],
                'channel' => $lead->channel,
                'source' => $lead->source,
                'contentId' => RolePermissions::visible('content') ? $lead->content_id : null,
                'service' => $lead->service,
                'serviceChoices' => $lead->serviceChoices(),
                'value' => $lead->value,
                'contractMonths' => $lead->contract_months,
                'contractStart' => $lead->contract_start?->toDateString(),
                'stage' => $lead->stage,
                'owner' => $lead->owner,
                'enteredAt' => $lead->entered_at->toDateString(),
            ],
            'services' => Pipeline::serviceCatalog($lead->serviceChoices()),
            'contents' => $this->contents(),
        ]);
    }

    public function update(LeadRequest $request, Lead $lead): RedirectResponse
    {
        $lead = DB::transaction(function () use ($request, $lead) {
            $lead = $lead->lockForChange('stage');
            $request->checkDuplicates($lead);
            $moved = $request->input('stage') !== $lead->stage;
            abort_if($moved && $lead->isClosed(), 409);

            $lead->update([
                ...$request->columns(),
                ...($moved ? ['stage_changed_at' => DayAgenda::today()] : []),
            ]);

            if ($moved) {
                LeadStageEvent::create([
                    'lead_id' => $lead->id,
                    'stage' => $lead->stage,
                    'entered_at' => DayAgenda::today(),
                ]);
            }

            $files = $request->file('files', []);

            if ($files !== []) {
                $note = $lead->notes()->create([
                    'author' => $request->user()->name,
                    'body' => '',
                ]);

                Attachments::store($lead, $files, $note, $moved && Pipeline::requirement($lead->stage) ? $lead->stage : null);
            }

            return $lead;
        });

        if ($lead->wasChanged('owner')) {
            LeadAssigned::send($lead, $request->user());
        }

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
        if (! RolePermissions::visible('content')) {
            return [];
        }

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
                    ->filter(fn (Content $content) => in_array($channel, (array) $content->channels, true))
                    ->map(fn (Content $content) => ['id' => $content->id, 'title' => $content->title])
                    ->values()
                    ->all(),
            ])
            ->all();
    }

    /** @return list<array{key: string, label: string, stalledAfterDays: int}> */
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
            $to ??= DayAgenda::today()->toDateString();
        }

        return Period::from($key, $from, $to, [...self::PERIODS, 'khusus'], 'bulan-ini');
    }

    /** @return array<string, mixed> */
    private function filters(Request $request, string $defaultPj): array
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

        return [
            'tahap' => in_array($tahap, $stages, true) ? $tahap : 'semua',
            'status' => in_array($request->query('status'), ['mandek', 'tanpa-follow-up'], true) ? $request->query('status') : 'semua',
            'channel' => in_array($channel, $channels, true) ? $channel : 'semua',
            'pj' => is_string($pj) && trim($pj) !== '' ? trim($pj) : $defaultPj,
            'grup' => is_string($grup) && isset(self::GROUP_COLUMNS[$grup]) ? $grup : 'tanpa',
            'q' => trim((string) $request->query('q', '')),
            'urut' => in_array($urut, $sorts, true) ? $urut : 'lama',
            'view' => $view === 'papan' ? 'papan' : 'tabel',
            // Old links with tampil=semua must not mix archived leads into active work.
            'tampil' => $tampil === 'tutup' ? 'tutup' : 'aktif',
            // Which board column has been asked to show more, and how many.
            'kolom' => in_array($kolom, $stages, true) ? $kolom : null,
            'per' => min(max((int) $request->query('per', self::PER_COLUMN), self::PER_COLUMN), 200),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Lead>
     */
    private function matching(array $filters, Period $period, ?int $ownerId): Builder
    {
        return Lead::query()
            ->where('stage', '!=', Lead::GRADUATED)
            ->when($ownerId, fn (Builder $query) => $query->where('owner_id', $ownerId))
            ->when(! $ownerId && $filters['pj'] !== 'semua', fn (Builder $query) => $this->constrainGroup($query, 'owner', $filters['pj']))
            ->when($filters['channel'] !== 'semua', fn ($query) => $query->where('channel', $filters['channel']))
            ->when(! $period->isOpen(), fn ($query) => $query->whereBetween('entered_at', [
                $period->from->toDateString(), $period->to->toDateTimeString(),
            ]))
            ->when($filters['q'], function ($query, $needle) {
                $like = '%'.$needle.'%';

                $query->where(fn ($group) => $group
                    ->where('company', 'like', $like)
                    ->orWhere('pic', 'like', $like)
                    ->orWhere(fn (Builder $services) => $services->matchingService($like))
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
     * @param  array<string, mixed>  $filters
     * @return list<array<string, mixed>>
     */
    private function groups(Builder $query, array $filters, Request $request): array
    {
        $column = self::GROUP_COLUMNS[$filters['grup']];
        $order = array_flip(Pipeline::keys());
        // Use the same partition for the totals and rows, including both forms of an empty PJ.
        $query->select('leads.*');
        if ($column === 'service') {
            // A migrated record retains the original subservice in the old column.
            // Group it with its parent and count each multi-service lead only once.
            $cases = [];
            $bindings = [];
            foreach (Pipeline::services() as $main) {
                $cases[] = 'when json_extract(service_choices, ?) = service then ?';
                $bindings[] = '$."'.$main.'"[0]';
                $bindings[] = $main;
            }
            $query->selectRaw('case '.implode(' ', $cases).' else service end as group_key', $bindings);
        } elseif ($column === 'owner') {
            $query->selectRaw("coalesce(nullif(owner, ''), 'tanpa') as group_key");
        } else {
            $query->addSelect($column.' as group_key');
        }
        $base = Lead::query()->fromSub($query, 'leads');
        $groups = (clone $base)->toBase()
            ->selectRaw('group_key, count(*) as total, sum(value) as amount')
            ->groupBy('group_key')
            ->get()
            ->map(function (object $row) use ($column) {
                $name = (string) $row->group_key;

                return [
                    'key' => $name,
                    'label' => match ($column) {
                        'stage' => Pipeline::label($name),
                        'channel' => Pipeline::channels()[$name] ?? $name,
                        'owner' => $name === 'tanpa' ? 'Tanpa PJ' : $name,
                        default => $name,
                    },
                    'count' => (int) $row->total,
                    'value' => (int) $row->amount,
                ];
            })
            ->sortBy(fn (array $group) => $column === 'stage'
                ? ($order[$group['key']] ?? PHP_INT_MAX)
                : ($group['key'] === 'tanpa' ? 1 : 0).mb_strtolower($group['label']));

        // Old bookmarks carry one page and an optional group. Other groups start on page one.
        $legacyKey = $request->query('bagian', $groups->first()['key'] ?? null);
        $pages = $request->array('halaman');
        $batches = [];
        foreach ($groups as $group) {
            $name = $group['key'];
            $fallback = $legacyKey === $name ? $request->integer('page', 1) : 1;
            $requested = filter_var($pages[$name] ?? $fallback, FILTER_VALIDATE_INT);
            $last = (int) ceil($group['count'] / self::PER_GROUP);
            $batches[max(1, min($requested ?: 1, $last))][] = $name;
        }

        // Fetch five rows per group in one query for all groups on the same page.
        $rows = [];
        foreach ($batches as $page => $keys) {
            $batch = $this->sorted(clone $base, $filters['urut'])
                ->whereIn('group_key', $keys)->orderBy('id')
                ->offset(($page - 1) * self::PER_GROUP)
                ->groupLimit(self::PER_GROUP, 'group_key')
                ->get()->groupBy('group_key');
            foreach ($keys as $name) {
                $rows[$name] = [$batch->get($name, collect()), $page];
            }
        }

        $result = [];
        foreach ($groups as $group) {
            [$items, $number] = $rows[$group['key']];
            $page = new LengthAwarePaginator($items, $group['count'], self::PER_GROUP, $number);
            $result[] = [...$group, 'rows' => $this->pageData($page)];
        }

        return $result;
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
                ->orderByRaw('case when stalled_at < ? then 0 else 1 end', [DayAgenda::today()->toDateString()])
                ->orderBy('stage_changed_at'),
        };
    }

    /**
     * @param  Builder<Lead>  $query
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    private function page(Builder $query, array $filters, int $rowCount): array
    {
        // Closing the last row on a page can make that page disappear on Back.
        $last = max(1, (int) ceil($rowCount / self::PER_PAGE));
        $number = max(1, min(request()->integer('page', 1), $last));
        $page = $this->sorted($query, $filters['urut'])
            ->orderBy('id')
            ->paginate(self::PER_PAGE, page: $number, total: $rowCount);

        return $this->pageData($page);
    }

    /**
     * @param  LengthAwarePaginator<int, Lead>  $page
     * @return array<string, mixed>
     */
    private function pageData(LengthAwarePaginator $page): array
    {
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
                Lead::ACTIVE, DayAgenda::today()->toDateString(),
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
     *
     * @return array<int, array{key: string, label: string, enteredAt: string, days: int, current: bool}>
     */
    private function timeline(Lead $lead): array
    {
        $events = $lead->stageEvents;
        $today = $lead->closed_at ?? DayAgenda::today();

        return $events->map(function (LeadStageEvent $event, int $index) use ($events, $today) {
            $next = $events->get($index + 1);
            $ends = $next->entered_at ?? $today;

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
