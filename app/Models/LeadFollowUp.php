<?php

namespace App\Models;

use App\Models\Concerns\RecordsActivity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * @property Carbon $scheduled_for
 * @property Carbon|null $started_at
 * @property Carbon|null $completed_at
 */
class LeadFollowUp extends Model
{
    use RecordsActivity;

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'scheduled_for' => 'date',
            'done' => 'boolean',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    /** @return BelongsTo<Lead, $this> */
    public function lead(): BelongsTo
    {
        return $this->belongsTo(Lead::class);
    }

    public function outcomeLabel(): ?string
    {
        return $this->outcome ? config('followups.outcomes.'.$this->outcome.'.label', $this->outcome) : null;
    }

    public function activityType(): string
    {
        return 'follow-up';
    }

    public function activityLabel(): string
    {
        return (string) $this->note;
    }

    public function activityUrl(): ?string
    {
        return $this->lead_id
            ? route('leads.show', $this->lead_id, false)
            : null;
    }
}
