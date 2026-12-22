<?php

namespace App\Notifications;

use App\Models\Lead;
use App\Models\User;
use App\Support\Pipeline;
use App\Support\RolePermissions;
use Illuminate\Notifications\Notification;

final class LeadAssigned extends Notification
{
    private function __construct(private Lead $lead, private string $actor) {}

    public static function send(Lead $lead, User $actor): void
    {
        if (! $lead->owner_id || $lead->isClosed() || $lead->owner_id === $actor->id) {
            return;
        }

        $owner = $lead->ownerAccount()->first();
        if ($owner && (RolePermissions::forUser($owner)['leads'] ?? 'off') !== 'off') {
            $owner->notify(new self($lead, $actor->name));
        }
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
            'kind' => 'lead',
            'title' => $this->actor.' menunjuk kamu sebagai penanggung jawab',
            'body' => $this->lead->displayName().' · '.Pipeline::label($this->lead->stage),
            'url' => route('leads.show', $this->lead->id, false),
        ];
    }
}
