<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\User;
use App\Notifications\FollowUpReminder;
use App\Support\DayAgenda;
use App\Support\ReminderDelivery;
use App\Support\ReportRecoveryPriority;
use App\Support\RolePermissions;
use Illuminate\Console\Command;

class RemindFollowUps extends Command
{
    protected $signature = 'followups:remind';

    protected $description = 'Ingatkan PJ, beri tahu manager saat terlambat, dan tandai lead yang perlu dihubungi kembali';

    public function handle(): int
    {
        $today = DayAgenda::today();
        $upcoming = $today->copy()->addDays(config('followups.remind_before_days'));
        $late = $today->copy()->subDays(config('followups.escalate_after_days'));
        $team = User::where('is_active', true)->get()
            ->filter(fn (User $user) => (RolePermissions::forUser($user)['leads'] ?? 'off') !== 'off')
            ->keyBy('id');
        $managers = $team->where('access_role', 'manager');

        // Catch up after downtime without sending yesterday's advance reminders.
        LeadFollowUp::query()->where('done', false)
            ->where(fn ($query) => $query->whereDate('scheduled_for', $upcoming)
                ->orWhereDate('scheduled_for', '<=', $late))
            ->whereRelation('lead', 'status', Lead::ACTIVE)
            ->with('lead:id,company,entity,owner,owner_id,status')
            ->chunkById(200, function ($items) use ($today, $upcoming, $team, $managers) {
                $pending = [];
                foreach ($items as $item) {
                    $lead = $item->lead;
                    if (! $lead || $lead->isClosed()) {
                        continue;
                    }

                    $date = $item->scheduled_for->toDateString();
                    $body = $lead->displayName().' · '.$item->via.' · '.$item->scheduled_for->format('d/m/Y');
                    if ($item->scheduled_for->isSameDay($upcoming)) {
                        if ($owner = $team->get($lead->owner_id)) {
                            $notice = new FollowUpReminder($owner->id, "owner/$item->id/$date", $lead->id, 'Pengingat follow-up', $body);
                            $pending[$notice->id] = [$owner, $notice];
                        }

                        continue;
                    }

                    $days = (int) $item->scheduled_for->diffInDays($today);
                    foreach ($managers as $manager) {
                        $notice = new FollowUpReminder($manager->id, "late/$item->id/$date", $lead->id,
                            "Follow-up terlambat $days hari", $body.' · PJ '.($lead->owner ?: 'belum ditentukan'));
                        $pending[$notice->id] = [$manager, $notice];
                    }
                }

                ReminderDelivery::send($pending);
            });

        ReportRecoveryPriority::pending($today)
            ->where(fn ($q) => $q->where('leads.status', Lead::ACTIVE)
                ->orWhereDate('leads.revisit_on', $upcoming)->orWhereDate('leads.revisit_on', '<=', $today))
            ->select(['leads.id', 'leads.company', 'leads.entity', 'leads.owner', 'leads.owner_id',
                'leads.status', 'leads.revisit_on', 'origin.id as cycle_id'])
            ->chunkById(200, function ($leads) use ($team, $managers, $today, $late) {
                $pending = [];
                foreach ($leads as $lead) {
                    $owner = $team->get($lead->owner_id);
                    if (! $lead->isClosed()) {
                        if ($owner) {
                            $notice = new FollowUpReminder($owner->id, "reopened/$lead->id/".$lead->getAttribute('cycle_id'),
                                $lead->id, 'Jadwalkan follow-up recovery', $lead->displayName().' · Kembali aktif tanpa follow-up');
                            $pending[$notice->id] = [$owner, $notice];
                        }

                        continue;
                    }

                    $on = $lead->revisit_on;
                    if ($on === null) {
                        continue;
                    }
                    $date = $on->toDateString();
                    $body = $lead->displayName().' · Belum butuh sekarang · '.$on->format('d/m/Y');
                    $advance = $on->gt($today);
                    $escalate = $on->lte($late);
                    if ($owner && ! ($escalate && $managers->has($owner->id))) {
                        // Preserve existing due-date receipts, including after scheduler downtime.
                        $event = $advance ? "revisit-before/$lead->id/$date" : "revisit/$lead->id/$date";
                        $notice = new FollowUpReminder($owner->id, $event, $lead->id,
                            $advance ? 'Pengingat hubungi kembali' : 'Waktunya menghubungi kembali', $body);
                        $pending[$notice->id] = [$owner, $notice];
                    }

                    if ($escalate) {
                        $days = (int) $on->diffInDays($today);
                        foreach ($managers as $manager) {
                            $notice = new FollowUpReminder($manager->id, "revisit-late/$lead->id/$date", $lead->id,
                                "Recovery terlambat $days hari", $body.' · PJ '.($lead->owner ?: 'belum ditentukan'));
                            $pending[$notice->id] = [$manager, $notice];
                        }
                    }
                }
                ReminderDelivery::send($pending);
            }, 'leads.id', 'id');

        return self::SUCCESS;
    }
}
