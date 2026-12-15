<?php

namespace App\Support;

use App\Models\Content;
use App\Models\Lead;
use App\Models\User;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

/** A shared agenda. Each source remains responsible for its own changes. */
final class DayAgenda
{
    private const TIMEZONE = 'Asia/Makassar';

    private const TABS = ['today', 'late', 'upcoming', 'done'];

    private const KINDS = ['task', 'content', 'followup'];

    /** Compare local calendar dates with Eloquent date casts at the same midnight. */
    public static function today(): Carbon
    {
        return Carbon::parse(Carbon::now(self::TIMEZONE)->toDateString());
    }

    /** @return array<string, mixed> */
    public static function forUser(Request $request, int $size = 5): array
    {
        $user = $request->user();
        $now = Carbon::now(self::TIMEZONE);
        $today = $now->toDateString();
        $mine = $request->query('scope') === 'mine';
        $tab = in_array($request->query('agenda'), self::TABS, true) ? $request->query('agenda') : 'today';
        $kind = in_array($request->query('kind'), self::KINDS, true) ? $request->query('kind') : 'all';

        $work = self::work($mine ? $user : null);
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
            'today' => $today,
            'hour' => $now->hour,
            'scope' => $mine ? 'mine' : 'team',
            'tab' => $tab,
            'kind' => $kind,
            'counts' => $counts,
            'page' => $page,
            'last' => $last,
            'members' => User::query()->orderBy('name')->get(['id', 'name']),
            'items' => $items->map(fn ($item) => self::row($item, $user)),
        ];
    }

    /** Merge before paginating so a source with many overdue items cannot distort the totals. */
    private static function work(?User $mine): Builder
    {
        $tasks = DB::table('tasks')
            ->leftJoin('users', 'users.id', '=', 'tasks.assigned_to')
            ->when($mine, fn ($q) => $q->where('tasks.assigned_to', $mine->id))
            ->selectRaw("'task' as kind, tasks.id, tasks.title, users.name as owner,
                date(due_on) as due, due_time as at_time, (completed_at is not null) as done,
                completed_at as finished_at, assigned_to, created_by, null as lead_id, null as detail,
                null as note, null as channels, null as entity");

        $content = DB::table('contents')
            ->when($mine, fn ($q) => $q->where('owner', $mine->name))
            ->selectRaw("'content', id, title, owner, date(scheduled_for), scheduled_time,
                (status = ?), published_at, null, null, null, status, null, channels, null", [Content::PUBLISHED]);

        $followUps = DB::table('lead_follow_ups as f')
            ->join('leads as l', 'l.id', '=', 'f.lead_id')
            ->where('l.status', Lead::ACTIVE)
            ->when($mine, fn ($q) => $q->where('l.owner', $mine->name))
            ->selectRaw("'followup', f.id, l.company, l.owner, date(f.scheduled_for), null,
                f.done, f.updated_at, null, null, l.id, f.via, f.note, null, l.entity");

        return DB::query()->fromSub($tasks->unionAll($content)->unionAll($followUps), 'work');
    }

    /** @return array<string, mixed> */
    private static function row(\stdClass $item, User $user): array
    {
        $creator = $item->created_by === $user->id;

        return [
            'kind' => $item->kind,
            'id' => $item->id,
            'title' => trim($item->entity.' '.$item->title),
            'channels' => $item->channels ? json_decode($item->channels, true) : [],
            'owner' => $item->owner,
            'due' => $item->due,
            'time' => $item->at_time ? substr($item->at_time, 0, 5) : null,
            'done' => (bool) $item->done,
            'detail' => $item->kind === 'content' ? ContentPlan::label($item->detail) : $item->detail,
            'note' => $item->note,
            'leadId' => $item->lead_id,
            'assignee' => $item->assigned_to,
            'editable' => $creator || $item->assigned_to === $user->id,
            'deletable' => $creator,
        ];
    }
}
