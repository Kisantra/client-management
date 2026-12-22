<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Notifications\Notification;

/** Scheduled notices have a stable ID per recipient and milestone, even after a restart. */
final class ReminderDelivery
{
    /** @param array<string, array{User, Notification}> $pending */
    public static function send(array $pending): void
    {
        foreach (array_chunk($pending, 500, preserve_keys: true) as $batch) {
            $sent = DatabaseNotification::whereKey(array_keys($batch))->pluck('id')->flip();
            foreach ($batch as $id => [$owner, $notice]) {
                if ($sent->has($id)) {
                    continue;
                }

                try {
                    $owner->notify($notice);
                } catch (UniqueConstraintViolationException $error) {
                    if (! $owner->notifications()->whereKey($id)->exists()) {
                        throw $error;
                    }
                }
            }
        }
    }
}
