<?php

namespace App\Models;

use App\Models\Concerns\HasOwner;
use App\Models\Concerns\RecordsActivity;
use App\Support\ContentPlan;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * One piece of content on the team's calendar, from draft to live.
 *
 * The chain this product exists for runs through here: a lead records which
 * piece brought it in, so a piece can say how many leads it produced and how
 * many of those became clients.
 *
 * @property list<string>|null $channels
 * @property Carbon $scheduled_for
 * @property Carbon|null $published_at
 * @property Carbon $status_changed_at
 * @property int|null $owner_id
 */
class Content extends Model
{
    use HasOwner, RecordsActivity;

    public const PUBLISHED = 'published';

    protected $guarded = [];

    protected function casts(): array
    {
        return [
            'channels' => 'array',
            'scheduled_for' => 'date',
            'published_at' => 'date',
            'status_changed_at' => 'date',
        ];
    }

    /**
     * The hour a piece goes out, in one form the whole app agrees on: 09:00.
     *
     * Null when nobody has decided one — a real state, not a missing value, so
     * it is never filled in with a default that would read as a plan.
     */
    public function scheduledTime(): ?string
    {
        if (! $this->scheduled_time) {
            return null;
        }

        return Carbon::parse($this->scheduled_time)->format('H:i');
    }

    /**
     * Leads that came in from this piece.
     *
     * @return HasMany<Lead, $this>
     */
    public function leads(): HasMany
    {
        return $this->hasMany(Lead::class);
    }

    /** @return HasMany<ContentStatusEvent, $this> */
    public function statusEvents(): HasMany
    {
        return $this->hasMany(ContentStatusEvent::class)->orderBy('at')->orderBy('id');
    }

    /** @return HasMany<ContentComment, $this> */
    public function comments(): HasMany
    {
        return $this->hasMany(ContentComment::class)->latest()->latest('id');
    }

    /**
     * Where it went live, one address per channel.
     *
     * @return HasMany<ContentLink, $this>
     */
    public function links(): HasMany
    {
        return $this->hasMany(ContentLink::class);
    }

    /**
     * The addresses as the browser reads them: channel to address.
     *
     * Ordered by the piece's own channels so the panel lists Instagram before
     * TikTok when that is the order they were ticked in — the same order the
     * calendar draws the marks in.
     *
     * @return array<string, string>
     */
    public function linkMap(): array
    {
        $links = $this->relationLoaded('links') ? $this->links : $this->links()->get();
        $byChannel = $links->pluck('url', 'channel');

        return collect($this->channels ?? [])
            ->mapWithKeys(fn (string $channel) => [$channel => $byChannel->get($channel)])
            ->merge($byChannel->except($this->channels ?? []))
            ->filter()
            ->all();
    }

    public function isPublished(): bool
    {
        return $this->status === self::PUBLISHED;
    }

    /** Past its date and still not live. */
    public function isLate(): bool
    {
        return ! $this->isPublished() && $this->scheduled_for->startOfDay()->lt(Carbon::today());
    }

    public function daysLate(): int
    {
        return $this->isLate()
            ? (int) $this->scheduled_for->startOfDay()->diffInDays(Carbon::today())
            : 0;
    }

    /**
     * How long the piece has stood in its current status. A published piece
     * stops counting on the day it went live: nothing is waiting any more.
     */
    public function daysInStatus(): int
    {
        $until = $this->isPublished() ? ($this->published_at ?? Carbon::today()) : Carbon::today();

        return max((int) $this->status_changed_at->startOfDay()->diffInDays($until), 0);
    }

    /** Sitting in a status longer than config/content.php tolerates. */
    public function isStuck(): bool
    {
        $limit = ContentPlan::stuckAfter($this->status);

        return $limit !== null && $this->daysInStatus() > $limit;
    }

    /**
     * @param  Builder<Content>  $query
     * @return Builder<Content>
     */
    public function scopePublished(Builder $query): Builder
    {
        return $query->where('status', self::PUBLISHED);
    }

    /**
     * @param  Builder<Content>  $query
     * @return Builder<Content>
     */
    public function scopeLate(Builder $query): Builder
    {
        return $query
            ->where('status', '!=', self::PUBLISHED)
            ->whereDate('scheduled_for', '<', Carbon::today());
    }

    /**
     * The row shape the calendar, the list and the detail page all read.
     *
     * Late and stuck are decided here, from config, so no screen can disagree
     * with another about the same piece.
     *
     * @return array<string, mixed>
     */
    public function toRow(): array
    {
        return [
            'id' => $this->id,
            'title' => $this->title,
            'channels' => $this->channels ?? [],
            'pillar' => $this->pillar,
            'pillarLabel' => ContentPlan::pillarLabel($this->pillar),
            'type' => $this->type,
            'typeLabel' => ContentPlan::typeLabel($this->type),
            'status' => $this->status,
            'statusLabel' => ContentPlan::label($this->status),
            'scheduledFor' => $this->scheduled_for->toDateString(),
            'scheduledTime' => $this->scheduledTime(),
            'publishedAt' => $this->published_at?->toDateString(),
            'owner' => $this->owner ?: null,
            /* One address per channel. A piece on Instagram and TikTok has two,
               and which of them you meant is a real question. */
            'links' => $this->linkMap(),
            'late' => $this->isLate(),
            'daysLate' => $this->daysLate(),
            'daysInStatus' => $this->daysInStatus(),
            'stuck' => $this->isStuck(),
            'stuckAfter' => ContentPlan::stuckAfter($this->status),
            // Present when the query counted them; the chain, in two numbers.
            'leads' => isset($this->leads_count) ? (int) $this->leads_count : null,
            'clients' => isset($this->clients_count) ? (int) $this->clients_count : null,
        ];
    }

    public function activityType(): string
    {
        return 'konten';
    }

    public function activityLabel(): string
    {
        return (string) $this->title;
    }

    public function activityUrl(): ?string
    {
        return route('content.show', $this, false);
    }

    /** @return list<string> */
    public function activityIgnores(): array
    {
        return ['owner_id', 'status_changed_at'];
    }
}
