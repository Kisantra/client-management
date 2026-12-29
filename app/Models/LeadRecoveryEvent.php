<?php

namespace App\Models;

use App\Models\Concerns\BelongsToLead;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use App\Support\Report;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Append only. Each closure starts a new cycle, even on the same business day.
 *
 * @property Carbon|null $occurred_on
 * @property Carbon|null $previous_on
 * @property Carbon|null $revisit_on
 * @property int|null $closure_id
 * @property string|null $outcome
 * @property string|null $result_note
 */
class LeadRecoveryEvent extends Model
{
    use BelongsToLead;

    public const UPDATED_AT = null;

    protected $guarded = [];

    protected function casts(): array
    {
        return ['occurred_on' => 'date', 'previous_on' => 'date', 'revisit_on' => 'date', 'value' => 'integer'];
    }

    /** @return HasMany<self, $this> */
    public function actions(): HasMany
    {
        return $this->hasMany(self::class, 'closure_id')->orderBy('id');
    }

    public static function closed(Lead $lead): void
    {
        self::create([
            ...self::snapshot($lead),
            'kind' => 'closed',
            'reason' => $lead->closed_reason,
            'occurred_on' => $lead->closed_at,
        ]);
    }

    /** Lead writes are serialized by the controllers' lead row locks. */
    public static function changed(Lead $lead): void
    {
        if ($lead->wasChanged('status') && $lead->isClosed()) {
            self::closed($lead);

            return;
        }

        $kind = match (true) {
            $lead->wasChanged('status') && $lead->getOriginal('status') === Lead::CLOSED => 'reopened',
            $lead->isClosed() && $lead->closed_reason === 'belum_butuh' && $lead->wasChanged('revisit_on') => 'scheduled',
            $lead->wasChanged('stage') && $lead->isSigned()
                && ! in_array($lead->getOriginal('stage'), Lead::SIGNED, true) => 'signed',
            default => null,
        };
        if ($kind === null) {
            return;
        }

        $last = $lead->recoveryEvents()->latest('id')->first();
        if (! $last || ($kind === 'signed' && ! in_array($last->kind, ['reopened', 'replied'], true))) {
            return;
        }

        $last->appendAction($lead, $kind);
    }

    public function appendAction(Lead $lead, string $kind, ?string $via = null, ?string $outcome = null, ?string $note = null): void
    {
        self::create([
            ...self::snapshot($lead),
            'closure_id' => $this->closure_id ?? $this->id,
            'kind' => $kind,
            'occurred_on' => DayAgenda::today(),
            'previous_on' => $this->revisit_on,
            'via' => $via, 'outcome' => $outcome, 'result_note' => $note,
        ]);
    }

    public function description(): string
    {
        $schedule = $this->revisit_on ? Report::shortDate($this->revisit_on) : 'Tanpa jadwal';

        return match ($this->kind) {
            'closed' => 'Ditutup di '.Pipeline::label($this->stage).' · '
                .($this->revisit_on ? 'Hubungi kembali '.$schedule : $schedule),
            'scheduled' => $this->previous_on
                ? 'Jadwal diubah · '.Report::shortDate($this->previous_on).' → '.$schedule
                : 'Jadwal ditetapkan · '.$schedule,
            'attempted' => 'Tidak ada jawaban via '.$this->via,
            'contacted' => 'Dihubungi via '.$this->via.($this->outcome ? ' · '.config('followups.outcomes.'.$this->outcome.'.label', $this->outcome) : ''),
            'replied' => 'Respons follow-up via '.$this->via,
            'reopened' => 'Dibuka kembali di tahap '.Pipeline::label($this->stage),
            'signed' => Pipeline::label($this->stage).' · Est. Rp '.number_format($this->value, 0, ',', '.'),
            default => 'Aktivitas recovery',
        };
    }

    /** @return array<string, mixed> */
    private static function snapshot(Lead $lead): array
    {
        return [
            'lead_id' => $lead->id, 'stage' => $lead->stage, 'value' => $lead->value ?? 0,
            'owner' => $lead->owner, 'actor' => auth()->user()?->name,
            'revisit_on' => $lead->revisit_on,
        ];
    }
}
