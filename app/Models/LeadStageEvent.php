<?php

namespace App\Models;

use App\Models\Concerns\BelongsToLead;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Carbon;

/** @property Carbon $entered_at */
class LeadStageEvent extends Model
{
    use BelongsToLead;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['entered_at' => 'date'];
    }
}
