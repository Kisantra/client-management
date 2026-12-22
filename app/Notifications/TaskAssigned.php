<?php

namespace App\Notifications;

use App\Models\Task;
use App\Models\User;
use App\Support\RolePermissions;
use Illuminate\Notifications\Notification;

final class TaskAssigned extends Notification
{
    private function __construct(private Task $task, private string $actor) {}

    public static function send(Task $task, User $actor): void
    {
        if ($task->completed_at || $task->assigned_to === $actor->id) {
            return;
        }

        $recipient = $task->assignee()->first();
        if ($recipient && $recipient->isNot($actor) && (RolePermissions::forUser($recipient)['tasks'] ?? 'off') !== 'off') {
            $recipient->notify(new self($task, $actor->name));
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
            'kind' => 'task',
            'title' => $this->actor.' menugaskan kamu',
            'body' => $this->task->title.' · Tenggat '.$this->task->due_on->format('d/m/Y')
                .($this->task->due_time ? ' '.substr($this->task->due_time, 0, 5).' WITA' : ''),
            'url' => route('tasks', ['task' => $this->task->id], false),
        ];
    }
}
