<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Models\User;
use App\Notifications\FollowUpReminder;
use App\Support\DayAgenda;
use App\Support\RolePermissions;
use Illuminate\Console\Command;
use Illuminate\Database\UniqueConstraintViolationException;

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
            ->keyBy('name');
        $managers = $team->where('access_role', 'manager');

        // A date column can include midnight on SQLite. Match both representations.
        $items = LeadFollowUp::query()->where('done', false)
            ->where(fn ($query) => $query->whereDate('scheduled_for', $upcoming)
                ->orWhereDate('scheduled_for', $late))
            ->whereRelation('lead', 'status', Lead::ACTIVE)
            ->with('lead:id,company,entity,owner,status')->lazyById();

        foreach ($items as $item) {
            $lead = $item->lead;
            if (! $lead || $lead->isClosed()) {
                continue;
            }
            $date = $item->scheduled_for->toDateString();
            $body = $lead->displayName().' · '.$item->via.' · '.$item->scheduled_for->format('d/m/Y');
            if ($item->scheduled_for->isSameDay($upcoming)) {
                $this->send($team->get($lead->owner), "owner/$item->id/$date", $lead, 'Pengingat follow-up', $body);
            } else {
                foreach ($managers as $manager) {
                    $this->send($manager, "late/$item->id/$date", $lead, 'Follow-up terlambat '.config('followups.escalate_after_days').' hari',
                        $body.' · PJ '.($lead->owner ?: 'belum ditentukan'));
                }
            }
        }

        foreach (Lead::dueForRevisit()->whereDate('revisit_on', $today)->lazyById() as $lead) {
            $this->send($team->get($lead->owner), "revisit/$lead->id/".$today->toDateString(), $lead,
                'Waktunya menghubungi kembali', $lead->displayName().' · Belum butuh sekarang');
        }

        return self::SUCCESS;
    }

    private function send(?User $recipient, string $event, Lead $lead, string $title, string $body): void
    {
        if (! $recipient) {
            return;
        }

        $notice = new FollowUpReminder($recipient->id, $event, $lead->id, $title, $body);
        if ($recipient->notifications()->whereKey($notice->id)->exists()) {
            return;
        }

        try {
            $recipient->notify($notice);
        } catch (UniqueConstraintViolationException $error) {
            if (! $recipient->notifications()->whereKey($notice->id)->exists()) {
                throw $error;
            }
        }
    }
}
