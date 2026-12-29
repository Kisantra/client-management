<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** A shared agenda. Each source remains responsible for its own changes. */
final class DayAgenda
{
    public const COLUMNS = ['todo' => 'Belum mulai', 'doing' => 'Dikerjakan', 'done' => 'Selesai'];

    private const PAGE_SIZE = 8;

    private const TIMEZONE = 'Asia/Makassar';

    private const TABS = ['today', 'late', 'upcoming', 'done'];

    private const KINDS = ['task', 'content', 'followup', 'recovery'];

    /** Compare local calendar dates with Eloquent date casts at the same midnight. */
    public static function today(): Carbon
    {
        return Carbon::parse(Carbon::now(self::TIMEZONE)->toDateString());
    }

    public static function requestedProgress(Request $request): string
    {
        return $request->validate(['progress' => ['required', 'string', Rule::in(array_keys(self::COLUMNS))]])['progress'];
    }

    /** @return array<string, mixed> */
    public static function forUser(Request $request, int $size = 5, bool $board = false, string $defaultScope = 'team', ?int $focusTask = null): array
    {
        $user = $request->user();
        $now = Carbon::now(self::TIMEZONE);
        $today = $now->toDateString();
        $mine = match ($request->query('scope')) {
            'mine' => true,
            'team' => false,
            default => $defaultScope === 'mine',
        };
        $tab = in_array($request->query('agenda'), self::TABS, true) ? $request->query('agenda') : 'today';
        $kind = in_array($request->query('kind'), self::KINDS, true) ? $request->query('kind') : 'all';

        $sources = ['task' => 'tasks', 'followup' => 'leads', 'recovery' => 'leads', 'content' => 'content'];
        $visible = RolePermissions::visible('tasks') ? array_keys(array_filter($sources, RolePermissions::visible(...))) : [];
        if (! in_array($kind, $visible, true)) {
            $kind = 'all';
        }
        $work = self::work($mine ? $user : null, $today, in_array('recovery', $visible, true))->whereIn('kind', $visible);
        $stats = (clone $work)
            ->selectRaw('kind, sum(case when due = ? then 1 else 0 end) as due_today', [$today])
            ->selectRaw('sum(case when due = ? and done = 1 then 1 else 0 end) as finished_today', [$today])
            ->selectRaw('sum(case when due < ? and done = 0 then 1 else 0 end) as late', [$today])
            ->selectRaw('sum(case when due > ? and done = 0 then 1 else 0 end) as upcoming', [$today])
            ->selectRaw('sum(done) as completed')
            ->groupBy('kind')->get()->keyBy('kind');

        $counts = [];
        foreach (self::KINDS as $type) {
            $stat = $stats->get($type);
            $counts[$type] = [
                'today' => (int) ($stat->due_today ?? 0),
                'finished' => (int) ($stat->finished_today ?? 0),
                'late' => (int) ($stat->late ?? 0),
                'upcoming' => (int) ($stat->upcoming ?? 0),
                'done' => (int) ($stat->completed ?? 0),
            ];
        }

        $totals = [];
        foreach (array_keys($counts['task']) as $key) {
            $totals[$key] = array_sum(array_column($counts, $key));
        }
        $counts['all'] = $totals;

        $total = $counts[$kind][$tab];
        $last = max(1, (int) ceil($total / $size));
        $page = min($last, max(1, $request->integer('agendaPage', 1)));
        if ($kind !== 'all') {
            $work->where('kind', $kind);
        }

        $columns = $board ? self::board(clone $work, $request, $today) : null;

        if ($focusTask !== null) {
            $work->orderByRaw('case when id = ? then 0 else 1 end', [$focusTask]);
        }

        match ($tab) {
            'late' => $work->where('done', 0)->where('due', '<', $today)->orderByDesc('due'),
            'upcoming' => $work->where('done', 0)->where('due', '>', $today)->orderBy('due'),
            'done' => $work->where('done', 1)->orderByDesc('finished_at')->orderByDesc('due'),
            default => $work->where('due', $today)->orderBy('done'),
        };

        $items = $total === 0 ? collect() : $work
            ->orderByRaw('case when at_time is null then 1 else 0 end')
            ->orderBy('at_time')->orderBy('kind')->orderBy('id')
            ->forPage($page, $size)->get();

        return [
            'board' => $columns,
            'today' => $today,
            'hour' => $now->hour,
            'scope' => $mine ? 'mine' : 'team',
            'tab' => $tab,
            'kind' => $kind,
            'counts' => $counts,
            'page' => $page,
            'last' => $last,
            'members' => ! RolePermissions::visible('tasks') ? [] : User::query()->where('is_active', true)
                ->whereIn('access_role', RolePermissions::rolesWithAccess('tasks'))->orderBy('name')->get(['id', 'name']),
            'items' => $items->map(fn ($item) => self::row($item, $user)),
        ];
    }

    /**
     * The agenda's date tabs overlap. The board partitions by progress instead,
     * so even a task finished today appears exactly once.
     *
     * @return array<string, mixed>
     */
    private static function board(Builder $work, Request $request, string $today): array
    {
        $due = $request->query('due');
        $due = in_array($due, ['today', 'late', 'upcoming'], true) ? $due : 'all';
        match ($due) {
            'today' => $work->where('due', $today),
            'late' => $work->where('due', '<', $today)->where('done', 0),
            'upcoming' => $work->where('due', '>', $today),
            default => null,
        };

        $progress = "case when done = 1 then 'done' when started_at is not null then 'doing' else 'todo' end";
        $totals = (clone $work)->selectRaw("$progress as progress, count(*) as total")
            ->groupBy('progress')->pluck('total', 'progress');
        $columns = [];

        foreach (self::COLUMNS as $key => $label) {
            $count = (int) $totals->get($key, 0);
            $last = max(1, (int) ceil($count / self::PAGE_SIZE));
            $page = min($last, max(1, $request->integer($key.'Page', 1)));
            $query = (clone $work)->whereRaw("$progress = ?", [$key]);
            if ($key === 'done') {
                $query->orderByDesc('finished_at');
            } else {
                if ($key === 'doing') {
                    $query->orderByDesc('started_at');
                }

                // Start with today's work, then the next deadlines, then the most recent backlog.
                $query->orderByRaw('case when due = ? then 0 when due > ? then 1 else 2 end', [$today, $today])
                    ->orderByRaw('case when due > ? then due end', [$today]);
            }
            $items = $count === 0 ? collect() : $query->orderByDesc('due')
                ->orderByRaw('case when at_time is null then 1 else 0 end')
                ->orderBy('at_time')->orderBy('kind')->orderBy('id')
                ->forPage($page, self::PAGE_SIZE)->get();
            $columns[] = [
                'key' => $key, 'label' => $label, 'count' => $count, 'last' => $last, 'page' => $page,
                'items' => $items->map(fn ($item) => self::row($item, $request->user())),
            ];
        }

        // Preserve previously recorded links when the publish dialog opens on the board.
        $ids = collect($columns)->pluck('items')->collapse()->where('kind', 'content')->where('done', false)->pluck('id');
        if ($ids->isNotEmpty()) {
            $links = DB::table('content_links')->whereIn('content_id', $ids)->get()->groupBy('content_id');
            foreach ($columns as $i => $column) {
                $columns[$i]['items'] = $column['items']->map(function (array $item) use ($links) {
                    if ($item['kind'] === 'content' && $links->has($item['id'])) {
                        $item['links'] = $links[$item['id']]->pluck('url', 'channel');
                    }

                    return $item;
                });
            }
        }

        return ['due' => $due, 'columns' => $columns];
    }

    /** Merge before paginating so a source with many overdue items cannot distort the totals. */
    private static function work(?User $mine, string $today, bool $recovery): Builder
    {
        $tasks = DB::table('tasks')
            ->leftJoin('users', 'users.id', '=', 'tasks.assigned_to')
            ->when($mine, fn ($q) => $q->where('tasks.assigned_to', $mine->id))
            ->selectRaw("'task' as kind, tasks.id, tasks.title, users.name as owner,
                date(due_on) as due, due_time as at_time, (completed_at is not null) as done,
                completed_at as finished_at, assigned_to, created_by, null as lead_id, null as detail,
                null as note, null as channels, null as entity, tasks.started_at, null as outcome, null as closed_on");

        $content = DB::table('contents')
            ->when($mine, fn ($q) => $q->where('owner_id', $mine->id))
            ->selectRaw("'content', id, title, owner, date(scheduled_for), scheduled_time,
                (status = ?), published_at, null, null, null, status, null, channels, null,
                case when status in ('review', 'approved') then status_changed_at end, null, null", [Content::PUBLISHED]);

        $followUps = DB::table('lead_follow_ups as f')
            ->join('leads as l', 'l.id', '=', 'f.lead_id')
            ->whereNull('l.deleted_at')
            ->where('l.status', Lead::ACTIVE)
            ->when($mine, fn ($q) => $q->where('l.owner_id', $mine->id))
            ->selectRaw("'followup', f.id, l.company, l.owner, date(f.scheduled_for), null,
                f.done, coalesce(f.completed_at, f.updated_at), null, null, l.id, f.via, f.note, null, l.entity, f.started_at, f.outcome, null");

        $work = $tasks->unionAll($content)->unionAll($followUps);
        if ($recovery) {
            // No duplicate task records. Reopened leads need a plan today, not an invented overdue date.
            $waiting = ReportRecoveryPriority::pending(Carbon::parse($today))
                ->when($mine, fn ($q) => $q->where('leads.owner_id', $mine->id))
                ->selectRaw("'recovery', latest.id, leads.company, leads.owner,
                    case when leads.status = ? then ? else date(leads.revisit_on) end,
                    null, 0, null, null, null, leads.id, leads.status, null, null, leads.entity,
                    null, null, date(origin.occurred_on)", [Lead::ACTIVE, $today]);
            $work->unionAll($waiting->toBase());
        }

        return DB::query()->fromSub($work, 'work');
    }

    /** @return array<string, mixed> */
    private static function row(\stdClass $item, User $user): array
    {
        $creator = $item->created_by === $user->id;
        $editable = ($creator || $item->assigned_to === $user->id) && RolePermissions::manages('tasks');
        $movable = RolePermissions::manages('tasks') && match ($item->kind) {
            'task' => $editable,
            'followup' => RolePermissions::manages('leads'),
            'content' => RolePermissions::manages('content'),
            default => false,
        };

        $recovery = $item->kind === 'recovery';
        $active = $recovery && $item->detail === Lead::ACTIVE;

        return [
            'kind' => $item->kind,
            ...($recovery ? ['recovery' => [
                'priority' => $active ? 'aktif' : 'jatuh-tempo',
                'eventId' => (int) $item->id, 'closed' => $item->closed_on,
                'revisitOn' => $active ? null : $item->due,
            ]] : []),
            'id' => $item->id,
            'title' => trim($item->entity.' '.$item->title),
            'channels' => $item->channels ? json_decode($item->channels, true) : [],
            'owner' => $item->owner,
            'due' => $item->due,
            'time' => $item->at_time ? substr($item->at_time, 0, 5) : null,
            'done' => (bool) $item->done,
            'inProgress' => ! $item->done && $item->started_at !== null,
            'detail' => match ($item->kind) {
                'content' => ContentPlan::label($item->detail),
                'recovery' => $active ? 'Jadwalkan follow-up' : 'Hubungi kembali',
                default => $item->detail,
            },
            'note' => $item->note,
            'outcome' => $item->outcome ? config('followups.outcomes.'.$item->outcome.'.label') : null,
            'leadId' => $item->lead_id,
            'assignee' => $item->assigned_to,
            'editable' => $editable,
            'deletable' => $creator && $editable,
            'destinations' => $movable ? array_keys(self::COLUMNS) : [],
        ];
    }
}
