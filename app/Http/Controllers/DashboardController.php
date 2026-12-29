<?php

namespace App\Http\Controllers;

use App\Models\Content;
use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\LeadStageEvent;
use App\Models\NewsBrief;
use App\Models\NewsItem;
use App\Support\DayAgenda;
use App\Support\Month;
use App\Support\Pipeline;
use App\Support\ReportRecoveryPriority;
use App\Support\RolePermissions;
use App\Support\Team;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Inertia\Inertia;
use Inertia\Response;

class DashboardController extends Controller
{
    /** The compact follow-up panel links to the complete agenda. */
    private const QUEUE_SHOWN = 7;

    private const MONTHS = [
        'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
        'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
    ];

    public function __invoke(Request $request): Response
    {
        $today = DayAgenda::today();
        $thisMonth = $today->copy()->startOfMonth();

        return Inertia::render('dashboard', [
            'pipeline' => fn () => RolePermissions::visible('leads') ? $this->pipeline() : [],

            'summary' => fn () => $this->summary($thisMonth),
            'monthlyLeads' => fn () => RolePermissions::visible('leads') ? $this->monthlyLeads() : [],
            'monthlyClients' => fn () => RolePermissions::visible('leads') ? $this->monthlyClients() : [],
            'closed' => fn () => RolePermissions::visible('leads') ? $this->closed($thisMonth) : [],
            'agenda' => fn () => DayAgenda::forUser($request, defaultScope: 'mine'),
            'load' => fn () => RolePermissions::visible('content') ? $this->load() : [],
            'hotNews' => fn () => RolePermissions::visible('content') ? $this->hotNews($today) : null,
            'recovery' => fn () => RolePermissions::visible('leads') ? ReportRecoveryPriority::dashboard($today) : null,
            'followUps' => fn () => RolePermissions::visible('leads') ? $this->followUps() : [],
        ]);
    }

    /**
     * One edition, ranked as on Berita Terbaru. Never pad a quiet morning
     * with older headlines, or present the legacy sheet as current news.
     *
     * @return array{date: string, briefId: int|null, items: list<array<string, mixed>>}|null
     */
    private function hotNews(Carbon $today): ?array
    {
        $stories = NewsItem::query()
            ->recent()
            ->whereBetween('picked_on', [$today->copy()->subDays(6)->toDateString(), $today->copy()->endOfDay()])
            ->orderByDesc('picked_on')
            ->orderByDesc('score')
            ->orderByDesc('published_at')
            ->orderByDesc('id')
            ->limit(4)
            ->get();

        $date = $stories->first()?->picked_on?->toDateString();
        if ($date === null) {
            return null;
        }

        return [
            'date' => $date,
            'briefId' => NewsBrief::whereDate('published_at', $date)
                ->latest('published_at')->latest('id')->first(['id'])?->id,
            'items' => array_values($stories
                ->takeWhile(fn (NewsItem $story) => $story->picked_on?->toDateString() === $date)
                ->map(fn (NewsItem $story) => $story->toRow())
                ->all()),
        ];
    }

    /** @return array<string, mixed> */
    private function summary(Carbon $thisMonth): array
    {
        $summary = RolePermissions::visible('content') ? ['published' => $this->published($thisMonth)] : [];
        if (! RolePermissions::visible('leads')) {
            return $summary;
        }
        $lastMonth = $thisMonth->copy()->subMonth();

        $leadsThisMonth = $this->enteredIn($thisMonth);
        $leadsLastMonth = $this->enteredIn($lastMonth);

        $clients = Lead::active()->where('stage', 'client')->count();
        $clientsLastMonth = $this->clientsAtEndOf($lastMonth);

        return [
            'leads' => [
                'value' => $leadsThisMonth,
                'deltaPercent' => $leadsLastMonth === 0
                    ? null
                    : (int) round((($leadsThisMonth - $leadsLastMonth) / $leadsLastMonth) * 100),
                'comparedTo' => self::MONTHS[$lastMonth->month - 1],
            ],
            'activeClients' => [
                'value' => $clients,
                'delta' => $clients - $clientsLastMonth,
                'comparedTo' => self::MONTHS[$lastMonth->month - 1],
            ],
            'stalled' => $this->stalled(),
            ...$summary,
        ];
    }

    /**
     * Content live this month against everything planned for it, plus the
     * working days left to close the gap. The target is the team's own plan,
     * not a number typed in somewhere.
     *
     * @return array{value: int, planned: int, workingDaysLeft: int}
     */
    private function published(Carbon $month): array
    {
        $range = Month::bounds($month);

        // Weekdays from tomorrow to the month's end, inclusive.
        $left = 0;

        for ($day = DayAgenda::today()->addDay(); $day->lte($month->copy()->endOfMonth()); $day->addDay()) {
            $left += $day->isWeekday() ? 1 : 0;
        }

        return [
            'value' => Content::published()->whereBetween('scheduled_for', $range)->count(),
            'planned' => Content::whereBetween('scheduled_for', $range)->count(),
            'workingDaysLeft' => $left,
        ];
    }

    /**
     * Count all open conversations due by today, but fetch lead details only
     * for the oldest follow-ups that fit in the dashboard preview.
     *
     * @return array{
     *     items: array<int, array<string, mixed>>,
     *     overdue: int, today: int, rest: int, unscheduled: int, revisits: int
     * }
     */
    private function followUps(): array
    {
        $today = DayAgenda::today();

        $owed = LeadFollowUp::query()
            ->where('done', false)
            ->whereDate('scheduled_for', '<=', $today)
            ->whereRelation('lead', 'status', Lead::ACTIVE);

        $counts = (clone $owed)->toBase()
            ->selectRaw('count(*) as total, count(case when date(scheduled_for) < ? then 1 end) as overdue', [$today->toDateString()])
            ->first();
        $total = (int) $counts->total;
        $overdue = (int) $counts->overdue;

        $items = $owed->with('lead:id,entity,company,stage,owner')
            ->oldest('scheduled_for')->orderBy('id')
            ->limit(self::QUEUE_SHOWN)->get();

        return [
            'items' => $items
                ->map(fn (LeadFollowUp $item) => [
                    'id' => $item->id,
                    'company' => trim($item->lead->entity.' '.$item->lead->company),
                    'leadId' => $item->lead_id,
                    'stage' => $item->lead->stage,
                    'stageLabel' => Pipeline::label($item->lead->stage),
                    'owner' => $item->lead->owner ?: null,
                    'via' => $item->via,
                    'note' => $item->note ?: null,
                    'on' => $item->scheduled_for->toDateString(),
                    'daysLate' => (int) $item->scheduled_for->startOfDay()->diffInDays($today),
                ])
                ->all(),
            'unscheduled' => Lead::withoutNextFollowUp()->count(),
            'revisits' => Lead::dueForRevisit()->count(),
            'overdue' => $overdue,
            'today' => $total - $overdue,
            'rest' => max($total - self::QUEUE_SHOWN, 0),
        ];
    }

    /**
     * Who is carrying what this week.
     *
     * The panel used to be five invented names against an invented capacity of
     * eight — every figure in it a literal in a front-end file. It reads the
     * calendar now, and it does not invent a target: nobody has told this app
     * how many pieces a week is one person's fair share, so it says who is
     * carrying most rather than who is over a line that was never drawn.
     *
     * The bar is measured against the busiest person, and the panel says so.
     * A length has to be measured against something stated, and the largest
     * load is the only denominator the data itself can supply.
     *
     * @return array{
     *     window: string, total: int, busiest: int,
     *     members: array<int, array{name: string, initials: string, due: int, late: int}>
     * }
     */
    private function load(): array
    {
        $today = DayAgenda::today();
        $week = [$today->copy()->startOfWeek(), $today->copy()->endOfWeek()];

        $pieces = Content::query()
            ->whereBetween('scheduled_for', $week)
            ->get(['owner', 'scheduled_for', 'status']);

        $due = $pieces
            ->groupBy(fn (Content $piece) => (string) $piece->owner)
            ->map(fn ($group) => [
                'due' => $group->count(),
                'late' => $group->filter(fn (Content $piece) => ! $piece->isPublished() && $today->gt($piece->scheduled_for))->count(),
            ]);

        /* The roster, not only the people who happen to have work: a name with
           nothing this week is the reading somebody came here for. */
        $members = collect(Team::members())
            ->map(fn (array $member) => [
                'name' => $member['name'],
                'initials' => self::initials($member['name']),
                'due' => (int) ($due[$member['name']]['due'] ?? 0),
                'late' => (int) ($due[$member['name']]['late'] ?? 0),
            ])
            ->sortBy([['due', 'desc'], ['name', 'asc']])
            ->values();

        return [
            'window' => $week[0]->day.'–'.$week[1]->day.' '.self::MONTHS[$week[1]->month - 1],
            'total' => $pieces->count(),
            'busiest' => (int) $members->max('due'),
            'members' => $members->all(),
        ];
    }

    /** Two letters at most: one name gives one, two or more give the ends. */
    private static function initials(string $name): string
    {
        $parts = preg_split('/\s+/u', trim($name)) ?: [];
        $parts = array_values(array_filter($parts));

        if ($parts === []) {
            return '?';
        }

        $first = mb_substr($parts[0], 0, 1);
        $last = count($parts) > 1 ? mb_substr(end($parts), 0, 1) : '';

        return mb_strtoupper($first.$last);
    }

    /** @return array<int, array{key: string, label: string, stalledAfterDays: int, count: int, stalled: int}> */
    private function pipeline(): array
    {
        // Use the same cut-off as the Lead::stalled() filter behind the link.
        $today = DayAgenda::today()->toDateString();

        $stats = Lead::query()
            ->active()
            ->selectRaw('stage, count(*) as total')
            ->selectRaw('sum(case when stage != ? and stalled_at < ? then 1 else 0 end) as stalled', [Lead::GRADUATED, $today])
            ->groupBy('stage')
            ->get()
            ->keyBy('stage');

        return collect(Pipeline::forClient())
            ->map(fn (array $stage) => [
                ...$stage,
                'count' => (int) ($stats[$stage['key']]->total ?? 0),
                'stalled' => (int) ($stats[$stage['key']]->stalled ?? 0),
            ])
            ->all();
    }

    /**
     * Counts cover the entire lead list. Only the three oldest rows need names.
     *
     * @return array{value: int, afterDays: int, worstStage: string|null, worstDays: int|null, items: array<int, array<string, mixed>>}
     */
    private function stalled(): array
    {
        $stalled = Lead::stalled()->where('stage', '!=', Lead::GRADUATED);
        $stages = (clone $stalled)
            ->selectRaw('stage, count(*) as total, min(stage_changed_at) as stage_changed_at')
            ->groupBy('stage')
            ->orderByDesc('total')
            ->orderBy('stage_changed_at')
            ->orderBy('stage')
            ->get();

        $worst = $stages->first();
        $preview = $worst ? $stalled
            ->oldest('stage_changed_at')->orderBy('id')->limit(3)
            ->get(['id', 'entity', 'company', 'stage', 'owner', 'stage_changed_at'])
            ->map(fn (Lead $lead) => [
                'id' => $lead->id,
                'company' => trim($lead->entity.' '.$lead->company),
                'owner' => $lead->owner ?: null,
                'stageLabel' => Pipeline::label($lead->stage),
                'daysInStage' => $lead->daysInStage(),
            ])->all() : [];

        return [
            'value' => (int) $stages->sum('total'),
            'afterDays' => Pipeline::threshold('lead'),
            'worstStage' => $worst ? Pipeline::label($worst->stage) : null,
            'worstDays' => $worst?->daysInStage(),
            'items' => $preview,
        ];
    }

    /**
     * What stopped this month, and at which stage it stopped.
     *
     * The stage is the point: leads lost at Kontak say the enquiries were never
     * a fit, leads lost at Proposal say the offer was.
     *
     * @return array{value: int, worstStage: string|null, worstStageCount: int, topReason: string|null}
     */
    private function closed(Carbon $month): array
    {
        $closed = Lead::closed()
            ->whereBetween('closed_at', Month::bounds($month))
            ->get(['stage', 'closed_reason']);

        $worst = collect(Pipeline::stages())
            ->map(fn (array $stage) => [
                'label' => $stage['label'],
                'count' => $closed->where('stage', $stage['key'])->count(),
            ])
            ->sortByDesc('count')
            ->first();

        $reason = collect(Pipeline::closeReasons())
            ->map(fn (array $reason, string $key) => [
                'label' => $reason['label'],
                'count' => $closed->where('closed_reason', $key)->count(),
            ])
            ->sortByDesc('count')
            ->first();

        return [
            'value' => $closed->count(),
            'worstStage' => $worst['count'] > 0 ? $worst['label'] : null,
            'worstStageCount' => $worst['count'],
            'topReason' => $reason['count'] > 0 ? $reason['label'] : null,
        ];
    }

    /** @return array<int, array{month: string, value: int}> */
    private function monthlyLeads(): array
    {
        $start = DayAgenda::today()->startOfMonth()->subMonths(11);

        return collect(range(0, 11))
            ->map(function (int $offset) use ($start) {
                $month = $start->copy()->addMonths($offset);

                return [
                    'month' => self::MONTHS[$month->month - 1],
                    'value' => $this->enteredIn($month),
                ];
            })
            ->all();
    }

    /**
     * Active clients at the end of each of the last six months.
     *
     * @return array<int, int>
     */
    private function monthlyClients(): array
    {
        $start = DayAgenda::today()->startOfMonth()->subMonths(5);

        return collect(range(0, 5))
            ->map(fn (int $offset) => $this->clientsAtEndOf($start->copy()->addMonths($offset)))
            ->all();
    }

    private function enteredIn(Carbon $month): int
    {
        return Lead::whereBetween('entered_at', Month::bounds($month))->count();
    }

    /**
     * Clients as of a month's end, counted from the moves that made them one.
     * Leaving is not tracked yet, so this only ever climbs.
     */
    private function clientsAtEndOf(Carbon $month): int
    {
        return LeadStageEvent::where('stage', 'client')
            ->whereDate('entered_at', '<=', $month->copy()->endOfMonth()->toDateString())
            ->whereRelation('lead', 'status', Lead::ACTIVE)
            ->distinct('lead_id')
            ->count('lead_id');
    }
}
