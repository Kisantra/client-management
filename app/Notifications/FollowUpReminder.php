<?php

namespace App\Notifications;

use Illuminate\Notifications\Notification;
use Ramsey\Uuid\Uuid;

class FollowUpReminder extends Notification
{
    public function __construct(
        int $recipientId,
        string $event,
        private int $leadId,
        private string $title,
        private string $body,
    ) {
        // The existing notifications primary key also protects concurrent runs.
        $this->id = Uuid::uuid5(Uuid::NAMESPACE_URL, "followup/$recipientId/$event")->toString();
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
            'kind' => 'followup',
            'title' => $this->title,
            'body' => $this->body,
            'url' => route('leads.show', $this->leadId, false),
        ];
    }
}
