<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Carbon;

/**
 * A manual task. Scheduled content and follow-ups stay in their own tables.
 *
 * @property int $id
 * @property string $title
 * @property int|null $created_by
 * @property int|null $assigned_to
 * @property Carbon $due_on
 * @property string|null $due_time
 * @property Carbon|null $started_at
 * @property Carbon|null $completed_at
 * @property-read User|null $assignee
 */
class Task extends Model
{
    protected $fillable = ['title', 'created_by', 'assigned_to', 'due_on', 'due_time', 'started_at', 'completed_at'];

    protected function casts(): array
    {
        return ['due_on' => 'date', 'started_at' => 'datetime', 'completed_at' => 'datetime'];
    }

    /** @return BelongsTo<User, $this> */
    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }
}
