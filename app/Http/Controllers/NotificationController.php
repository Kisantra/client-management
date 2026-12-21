<?php

namespace App\Http\Controllers;

use App\Models\Content;
use App\Notifications\ContentCommentAdded;
use App\Support\NotificationFeed;
use Illuminate\Http\Request;
use Illuminate\Pagination\Cursor;
use Illuminate\Validation\ValidationException;

class NotificationController extends Controller
{
    public function feed(Request $request)
    {
        $validated = $request->validate([
            'cursor' => ['nullable', 'string', 'max:512'],
            'unread' => ['boolean'],
        ]);
        $cursor = Cursor::fromEncoded($validated['cursor'] ?? null);
        $params = $cursor?->toArray();
        if (isset($validated['cursor']) && (
            ! is_string($params['id'] ?? null) ||
            ! is_string($params['created_at'] ?? null) ||
            ($params['_pointsToNextItems'] ?? null) !== true
        )) {
            throw ValidationException::withMessages(['cursor' => 'Posisi riwayat notifikasi tidak valid.']);
        }

        return response()->json(NotificationFeed::page(
            $request->user(), $cursor, $request->boolean('unread'),
        ))->header('Cache-Control', 'private, no-store');
    }

    public function read(Request $request, string $id)
    {
        NotificationFeed::visible($request->user())
            ->whereKey($id)
            ->firstOrFail()
            ->markAsRead();

        return back();
    }

    public function readComments(Request $request, Content $content)
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'max:100'],
            'ids.*' => ['uuid'],
        ]);

        // A reply that arrived after the thread was rendered must stay unread.
        $request->user()->unreadNotifications()
            ->where('type', ContentCommentAdded::class)
            ->where('data->url', route('content', ['konten' => $content->id], false))
            ->whereIn('id', $validated['ids'])
            ->update(['read_at' => now()]);

        return back();
    }

    public function readAll(Request $request)
    {
        NotificationFeed::visible($request->user())->whereNull('read_at')->update(['read_at' => now()]);

        $this->toast('Semua notifikasi sudah dibaca');

        return back();
    }
}
