<?php

namespace App\Console\Commands;

use App\Models\Lead;
use App\Models\User;
use App\Notifications\LeadStalled;
use App\Support\DayAgenda;
use App\Support\ReminderDelivery;
use App\Support\RolePermissions;
use Illuminate\Console\Command;

class RemindStalledLeads extends Command
{
    protected $signature = 'leads:remind-stalled';

    protected $description = 'Ingatkan penanggung jawab sekali saat lead melewati batas waktu tahapnya';

    public function handle(): int
    {
        $owners = User::where('is_active', true)->get()->keyBy('id')
            ->filter(fn (User $user) => (RolePermissions::forUser($user)['leads'] ?? 'off') !== 'off');

        $query = Lead::active()->where('stage', '!=', Lead::GRADUATED)
            ->whereDate('stalled_at', '<', DayAgenda::today())->whereIn('owner_id', $owners->keys())
            ->withMax('stageEvents as last_stage_event_id', 'id');

        // Check a batch at a time. Most stalled leads were already reported on an earlier day.
        $query->chunkById(250, function ($leads) use ($owners) {
            $pending = [];
            foreach ($leads as $lead) {
                if ($owner = $owners->get($lead->owner_id)) {
                    $notice = new LeadStalled($owner, $lead);
                    $pending[$notice->id] = [$owner, $notice];
                }
            }
            ReminderDelivery::send($pending);
        });

        return self::SUCCESS;
    }
}
