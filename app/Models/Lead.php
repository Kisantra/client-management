<?php

namespace App\Models;

use App\Models\Concerns\HasOwner;
use App\Models\Concerns\RecordsActivity;
use App\Support\DayAgenda;
use App\Support\LeadIdentity;
use App\Support\Pipeline;
use App\Support\ReportRecoveryPriority;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Carbon;
use Illuminate\Validation\ValidationException;

/**
 * @property array<string, list<string>>|null $service_choices
 * @property Carbon|null $last_contact_at
 * @property Carbon $stalled_at
 * @property-read bool $letters_numbered_exists
 * @property int|null $owner_id
 * @property Carbon|null $deleted_at
 * @property Carbon|null $contract_ends_at
 * @property Carbon $entered_at
 * @property Carbon $stage_changed_at
 * @property Carbon|null $closed_at
 * @property Carbon|null $contract_start
 * @property Carbon|null $revisit_on
 */
class Lead extends Model
{
    use HasOwner, RecordsActivity, SoftDeletes;

    /** Still being worked. */
    public const ACTIVE = 'aktif';

    /** Stopped: not won, and no longer expected to move. */
    public const CLOSED = 'tidak_lanjut';

    /** The stages where the client has signed and Project Management takes over. */
    public const SIGNED = ['deal', 'client'];

    /** A running client is read on the Clients page, not in the lead pipeline. */
    public const GRADUATED = 'client';

    protected $guarded = [];

    protected $hidden = LeadIdentity::COLUMNS;

    protected function casts(): array
    {
        return [
            'entered_at' => 'date',
            'stage_changed_at' => 'date',
            'last_contact_at' => 'date',
            'stalled_at' => 'date',
            'closed_at' => 'date',
            'revisit_on' => 'date',
            'contract_start' => 'date',
            'contract_ends_at' => 'date',
            'value' => 'integer',
            'contract_months' => 'integer',
            'office_lat' => 'float',
            'office_lng' => 'float',
            'service_choices' => 'array',
        ];
    }

    /**
     * Keep the stalled date in step with the stage.
     *
     * Nothing else may write it: a stage move and its tolerance always travel
     * together, so the column cannot drift away from config/pipeline.php.
     */
    protected static function booted(): void
    {
        static::saving(function (Lead $lead) {
            if (! $lead->exists || $lead->isDirty(['company', 'phone', 'email', 'npwp'])) {
                $lead->forceFill(LeadIdentity::keys($lead->getAttributes()));
            }

            $lead->stalled_at = Carbon::parse($lead->stage_changed_at)->addDays(Pipeline::threshold($lead->stage));

            // A twelve-month contract from 1 January runs through 31 December.
            $lead->contract_ends_at = $lead->contract_months && $lead->contract_start
                ? Carbon::parse($lead->contract_start)->addMonthsNoOverflow($lead->contract_months)->subDay()
                : null;
        });

        /*
         | Signing and un-signing are what Project Management hears about.
         | The stage dialog, the edit form, an issued letter, closing and
         | reopening all end in a save, so this is the one place that notices
         | instead of five that each have to remember. `updated` still has the
         | old values in getOriginal(), which is what makes the comparison.
         */
        static::created(function (Lead $lead) {
            if ($lead->isClosed()) {
                LeadRecoveryEvent::closed($lead);
            }
            if ($lead->isSigned()) {
                Handoff::follow($lead);
            }
        });

        static::updated(function (Lead $lead) {
            LeadRecoveryEvent::changed($lead);
            $was = $lead->getOriginal('status') !== self::CLOSED
                && in_array($lead->getOriginal('stage'), self::SIGNED, true);

            if ($was !== $lead->isSigned()) {
                Handoff::follow($lead);
            }
        });
    }

    /**
     * The published piece this lead came in from, when it is on the calendar.
     *
     * @return BelongsTo<Content, $this>
     */
    public function content(): BelongsTo
    {
        return $this->belongsTo(Content::class);
    }

    /** @return HasMany<LeadStageEvent, $this> */
    public function stageEvents(): HasMany
    {
        return $this->hasMany(LeadStageEvent::class)->orderBy('entered_at')->orderBy('id');
    }

    /** @return HasMany<LeadRecoveryEvent, $this> */
    public function recoveryEvents(): HasMany
    {
        return $this->hasMany(LeadRecoveryEvent::class);
    }

    /** @return HasOne<LeadRecoveryEvent, $this> */
    public function latestRecoveryEvent(): HasOne
    {
        return $this->hasOne(LeadRecoveryEvent::class)->latestOfMany();
    }

    /** @return HasMany<LeadNote, $this> */
    public function notes(): HasMany
    {
        return $this->hasMany(LeadNote::class)->latest('created_at')->latest('id');
    }

    /** @return HasMany<LeadFollowUp, $this> */
    public function followUps(): HasMany
    {
        return $this->hasMany(LeadFollowUp::class)->orderBy('scheduled_for');
    }

    /** @return HasMany<LeadAttachment, $this> */
    public function attachments(): HasMany
    {
        return $this->hasMany(LeadAttachment::class);
    }

    /** @return HasMany<Letter, $this> */
    public function letters(): HasMany
    {
        return $this->hasMany(Letter::class);
    }

    /** @return HasOne<Handoff, $this> */
    public function handoff(): HasOne
    {
        return $this->hasOne(Handoff::class);
    }

    /** Full display name, e.g. "PT Sinar Rejeki". */
    public function displayName(): string
    {
        return trim($this->entity.' '.$this->company);
    }

    /** The tolerance for this lead's current stage, in days. */
    public function threshold(): int
    {
        return Pipeline::threshold($this->stage);
    }

    /**
     * How long the lead has stood in its current stage.
     *
     * A closed lead stops counting on the day it closed: nobody is ignoring it
     * any more, so the number is a final duration rather than a growing debt.
     */
    public function daysInStage(): int
    {
        $until = $this->closed_at ?? DayAgenda::today();

        return (int) $this->stage_changed_at->startOfDay()->diffInDays($until);
    }

    public function daysSinceEntry(): int
    {
        return (int) $this->entered_at->startOfDay()->diffInDays(DayAgenda::today());
    }

    public function daysSinceContact(): int
    {
        return (int) ($this->last_contact_at ?? $this->entered_at)
            ->startOfDay()
            ->diffInDays(DayAgenda::today());
    }

    /** Lock inside the write transaction, after validation against the route-bound lead. */
    public function lockForChange(string $field): self
    {
        $current = self::lockForUpdate()->findOrFail($this->id);
        if ($current->status !== $this->status || $current->stage !== $this->stage) {
            throw ValidationException::withMessages([
                $field => 'Status atau tahap lead sudah berubah. Muat ulang halaman untuk melihat perubahan terbaru.',
            ]);
        }

        return $current;
    }

    public function isClosed(): bool
    {
        return $this->status === self::CLOSED;
    }

    /** Signed and still on: the client Project Management should be holding. */
    public function isSigned(): bool
    {
        return ! $this->isClosed() && in_array($this->stage, self::SIGNED, true);
    }

    /**
     * The contract term, or null for a client engaged on the spot.
     *
     * @return array{months: int, start: string, end: string, daysLeft: int}|null
     */
    public function contract(): ?array
    {
        if ($this->contract_ends_at === null) {
            return null;
        }

        return [
            'months' => $this->contract_months,
            'start' => $this->contract_start->toDateString(),
            'end' => $this->contract_ends_at->toDateString(),
            // Negative once the term has run out.
            'daysLeft' => (int) DayAgenda::today()->diffInDays($this->contract_ends_at, false),
        ];
    }

    /**
     * Why this lead may not be deleted, or null when it may.
     *
     * Keep the numbered register visible. A client held by Project Management
     * must also remain reachable here until the handoff is withdrawn. Reads the
     * `letters_numbered_exists` and `handoff` the caller loaded.
     */
    public function deletionBlocker(): ?string
    {
        if ($this->letters_numbered_exists) {
            return 'Punya surat bernomor, yang harus tetap tercatat.';
        }

        $handoff = $this->handoff;

        if ($handoff !== null && $handoff->status !== Handoff::WITHDRAWN && $handoff->sent_at !== null) {
            return 'Sudah diserahkan ke Project Management.';
        }

        return null;
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeWithDeletionFacts(Builder $query): Builder
    {
        return $query
            ->with('handoff')
            ->withExists(['letters as letters_numbered_exists' => fn (Builder $letters) => $letters->whereNotNull('number')]);
    }

    /** Only a lead someone is still meant to be working can be stalled. */
    public function isStalled(): bool
    {
        return ! $this->isClosed() && $this->stalled_at->startOfDay()->lt(DayAgenda::today());
    }

    /** All scheduling paths lock the parent before checking for pending work. */
    public function scheduleFollowUp(string $day, string $via, string $note, string $field): void
    {
        $pending = $this->followUps()->where('done', false)
            ->whereDate('scheduled_for', $day)->where('via', $via);
        if ($pending->exists()) {
            throw ValidationException::withMessages([
                $field => 'Sudah ada follow-up lewat cara yang sama pada tanggal ini. Pilih tanggal atau cara lain.',
            ]);
        }
        $this->followUps()->create([
            'scheduled_for' => $day,
            'via' => $via,
            'note' => $note,
        ]);
    }

    public function closeWithReason(string $reason, ?string $note, ?string $revisitOn): void
    {
        $this->update([
            'status' => self::CLOSED,
            'closed_reason' => $reason,
            'closed_note' => $note,
            'closed_at' => DayAgenda::today(),
            'revisit_on' => $reason === 'belum_butuh' ? $revisitOn : null,
        ]);
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeDueForRevisit(Builder $query): Builder
    {
        $today = DayAgenda::today();

        return $query->closed()->whereDate('revisit_on', '<=', $today)
            ->whereIn('leads.id', ReportRecoveryPriority::pending($today)->select('leads.id'));
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeWithoutNextFollowUp(Builder $query): Builder
    {
        return $query->active()->where('stage', '!=', self::GRADUATED)
            ->whereDoesntHave('followUps', fn (Builder $pending) => $pending->where('done', false));
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeStalled(Builder $query): Builder
    {
        return $query->active()->whereDate('stalled_at', '<', DayAgenda::today());
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', self::ACTIVE);
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeClosed(Builder $query): Builder
    {
        return $query->where('status', self::CLOSED);
    }

    /**
     * @param  Builder<Lead>  $query
     * @return Builder<Lead>
     */
    public function scopeMatchingService(Builder $query, string $like): Builder
    {
        // MySQL compares the JSON column case-sensitively, even on a case-insensitive table.
        return $query->where('service', 'like', $like)
            ->orWhereRaw('LOWER(CAST(service_choices AS CHAR)) LIKE ?', [mb_strtolower($like)]);
    }

    /**
     * The row shape every list, board and card reads.
     *
     * Days and stalled are computed here rather than in the browser, so the
     * table, the board and the dashboard cannot disagree about the same lead.
     *
     * @return array<string, mixed>
     */
    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'company' => $this->displayName(),
            'pic' => $this->pic,
            'owner' => $this->owner ?: null,
            'stage' => $this->stage,
            'channel' => $this->channel,
            'source' => $this->source ?: 'Tidak dicatat',
            'service' => $this->serviceSummary(),
            'value' => $this->value,
            'daysInStage' => $this->daysInStage(),
            'daysSinceContact' => $this->daysSinceContact(),
            'daysSinceEntry' => $this->daysSinceEntry(),
            'entryAt' => $this->entered_at->toDateString(),
            'threshold' => $this->threshold(),
            'stalled' => $this->isStalled(),
            'status' => $this->status,
            'closedReason' => Pipeline::closeReasonLabel($this->closed_reason),
            'closedAt' => $this->closed_at?->toDateString(),
            'revisitOn' => $this->revisit_on?->toDateString(),
        ];
    }

    /** @return array<string, list<string>> */
    public function serviceChoices(): array
    {
        return $this->service_choices
            ? Pipeline::orderedChoices($this->service_choices)
            : Pipeline::legacyService($this->service);
    }

    public function serviceSummary(): string
    {
        return $this->service_choices ? Pipeline::serviceSummary($this->service_choices) : $this->service;
    }

    public function activityType(): string
    {
        return 'lead';
    }

    public function activityLabel(): string
    {
        return trim($this->entity.' '.$this->company);
    }

    public function activityUrl(): ?string
    {
        return route('leads.show', $this, false);
    }

    /** @return list<string> */
    public function activityIgnores(): array
    {
        return ['owner_id', 'stage_changed_at', 'stalled_at', 'contract_ends_at', ...LeadIdentity::COLUMNS];
    }
}
