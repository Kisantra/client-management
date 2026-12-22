<?php

namespace App\Notifications;

use App\Models\Lead;
use App\Models\User;
use App\Support\Pipeline;
use Illuminate\Notifications\Notification;
use Ramsey\Uuid\Uuid;

final class LeadStalled extends Notification
{
    public function __construct(User $recipient, private Lead $lead)
    {
        $stage = $lead->last_stage_event_id ?? $lead->stage_changed_at->toDateString();
        $this->id = Uuid::uuid5(Uuid::NAMESPACE_URL, "stalled/$recipient->id/$lead->id/$lead->stage/$stage")->toString();
    }

    /** @return list<string> */
    public function via(object $notifiable): array
    {
        return ['database', 'broadcast'];
    }

    /** @return array<string, string> */
    public function toArray(object $notifiable): array
    {
        return [
            'kind' => 'stalled',
            'title' => 'Lead mandek di tahap '.Pipeline::label($this->lead->stage),
            'body' => $this->lead->displayName().' · Melewati batas '.$this->lead->threshold().' hari',
            'url' => route('leads.show', $this->lead->id, false),
        ];
    }
}
