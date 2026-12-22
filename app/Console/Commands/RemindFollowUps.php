<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\User;
use App\Notifications\FollowUpReminder;
use App\Support\DayAgenda;
use App\Support\ReminderDelivery;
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

        Lead::dueForRevisit()->chunkById(200, function ($leads) use ($team) {
            $pending = [];
            foreach ($leads as $lead) {
                if ($owner = $team->get($lead->owner_id)) {
                    $notice = new FollowUpReminder($owner->id, "revisit/$lead->id/".$lead->revisit_on->toDateString(),
                        $lead->id, 'Waktunya menghubungi kembali', $lead->displayName().' · Belum butuh sekarang');
                    $pending[$notice->id] = [$owner, $notice];
                }
            }
            ReminderDelivery::send($pending);
        });

        return self::SUCCESS;
    }
}
