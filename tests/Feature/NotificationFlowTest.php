<?php

use App\Models\Content;
use App\Models\User;
use App\Notifications\ContentCommentAdded;
use App\Notifications\ContentStatusChanged;
use Illuminate\Pagination\Cursor;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

beforeEach(function () {
    Carbon::setTestNow(Carbon::parse('2026-08-20 10:00'));
    $this->actor = User::factory()->create(['name' => 'Admin']);
    $this->teammate = User::factory()->create(['name' => 'Sari']);
    $this->actingAs($this->actor);
});

afterEach(fn () => Carbon::setTestNow());

function notifPiece(array $attributes = []): Content
{
    return Content::create([
        'title' => 'Batas Lapor SPT Badan',
        'channels' => ['instagram'],
        'type' => 'carousel',
        'status' => 'draft',
        'scheduled_for' => Carbon::today()->addDays(5),
        'status_changed_at' => Carbon::today()->subDay(),
        ...$attributes,
    ]);
}

it('tells the rest of the team when a review note lands, but not the writer', function () {
    $content = notifPiece();

    $this->post(route('content.comments.store', $content), ['body' => 'Angka di slide 3 salah.'])
        ->assertRedirect();

    expect($this->teammate->notifications()->count())->toBe(1)
        ->and($this->actor->notifications()->count())->toBe(0);

    $data = $this->teammate->notifications()->first()->data;

    expect($data['title'])->toBe('Admin menambahkan catatan review')
        ->and($data['body'])->toContain('Batas Lapor SPT Badan')
        ->and($data['url'])->toBe('/content?konten='.$content->id)
        ->and($this->teammate->notifications()->first()->type)->toBe(ContentCommentAdded::class);
});

it('shows calendar discussion totals and marks only the comments seen by this reader', function () {
    $first = notifPiece();
    $second = notifPiece(['title' => 'Konten lain']);
    $this->post(route('content.comments.store', $first), ['body' => 'Tolong cek lagi.']);
    $seen = $this->teammate->notifications()->first();
    expect($seen->data['contentId'])->toBe($first->id)
        ->and($seen->data['commentId'])->toBe($first->comments()->first()->id);
    $this->post(route('content.comments.store', $second), ['body' => 'Lihat slide 3.']);
    $this->post(route('content.status.store', $first), ['status' => 'review']);

    $this->get(route('content'))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$first->id}.total", 1)
        ->has("commentActivity.{$first->id}.unread", 0));
    $this->actingAs($this->teammate)->get(route('content'))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$first->id}.unread", [$seen->id])
        ->has("commentActivity.{$second->id}.unread", 1));

    $receipts = $this->teammate->notifications()->pluck('id')->all();
    $this->actingAs($this->actor)->post(route('content.comments.store', $first), ['body' => 'Baru saja masuk.']);
    $this->actingAs($this->teammate)->post(route('content.comments.store', $first), ['body' => 'Sudah saya cek.']);
    $receipts[] = $this->actor->notifications()->first()->id;
    $this->post(route('notifications.read-comments', $first), ['ids' => $receipts])->assertRedirect();

    expect($seen->fresh()->read_at)->not->toBeNull()
        ->and($this->actor->unreadNotifications()->count())->toBe(1)
        ->and($this->teammate->unreadNotifications()->count())->toBe(3);
    $this->get(route('content'))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$first->id}.total", 3)
        ->has("commentActivity.{$first->id}.unread", 1)
        ->has("commentActivity.{$second->id}.unread", 1));

    $this->post(route('notifications.read-all'));
    $this->get(route('content'))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$first->id}.total", 3)
        ->has("commentActivity.{$first->id}.unread", 0));
});

it('keeps badges scoped to visible events and ignores deleted comments', function () {
    $piece = notifPiece(['scheduled_for' => '2026-10-01']);
    $this->post(route('content.comments.store', $piece), ['body' => 'Catatan yang dihapus.']);
    $piece->comments()->delete();
    $piece->comments()->create(['author' => 'Sari', 'body' => 'Catatan sebelumnya.']);
    $this->actingAs($this->teammate)->get(route('content'))->assertInertia(fn ($page) => $page
        ->has('commentActivity', 0));
    $this->get(route('content', ['konten' => $piece->id]))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$piece->id}.total", 1)
        ->has("commentActivity.{$piece->id}.unread", 0));

    $legacy = $this->teammate->notifications()->create([
        'id' => (string) Str::uuid(),
        'type' => ContentCommentAdded::class,
        'data' => ['kind' => 'komentar', 'url' => '/content?konten='.$piece->id],
    ]);
    $this->get(route('content', ['bulan' => '2026-10']))->assertInertia(fn ($page) => $page
        ->where("commentActivity.{$piece->id}.unread", [$legacy->id]));
});

it('tells the team when a piece moves along the flow', function () {
    $content = notifPiece();

    $this->post(route('content.status.store', $content), ['status' => 'review'])
        ->assertRedirect();

    $notification = $this->teammate->notifications()->first();

    expect($notification->type)->toBe(ContentStatusChanged::class)
        ->and($notification->data['title'])->toBe('Admin memindahkan konten ke Review')
        ->and($notification->data['body'])->toContain('Draft → Review');

    // The same move through the edit form says the same thing.
    $this->post(route('content.update', $content->fresh()), [
        'title' => $content->title,
        'channels' => ['instagram'],
        'type' => 'carousel',
        'scheduled_for' => $content->scheduled_for->toDateString(),
        'status' => 'approved',
    ])->assertRedirect();

    expect($this->teammate->notifications()->count())->toBe(2);
});

it('shares the bell with every page and marks reads', function () {
    $content = notifPiece();

    $this->post(route('content.comments.store', $content), ['body' => 'Cek CTA-nya.']);
    $this->post(route('content.status.store', $content), ['status' => 'review']);

    $this->actingAs($this->teammate);

    $this->get(route('dashboard'))
        ->assertInertia(fn ($page) => $page
            ->where('notifications.unread', 2)
            ->has('notifications.items', 2)
            ->where('notifications.items.0.readAt', null)
        );

    $first = $this->teammate->notifications()->first();

    $this->post(route('notifications.read', $first->id))->assertRedirect();

    expect($first->fresh()->read_at)->not->toBeNull()
        ->and($this->teammate->unreadNotifications()->count())->toBe(1);

    $this->post(route('notifications.read-all'))->assertRedirect();

    expect($this->teammate->unreadNotifications()->count())->toBe(0);
});

it('loads older and unread notifications for the signed-in user including ties', function () {
    $create = function (User $recipient, int $minutes, bool $read) {
        $notice = $recipient->notifications()->create([
            'id' => (string) Str::uuid(),
            'type' => ContentCommentAdded::class,
            'data' => ['kind' => 'komentar', 'title' => 'Ulasan', 'body' => 'Revisi', 'url' => '/content'],
            'created_at' => now()->subMinutes($minutes),
            'read_at' => $read ? now() : null,
        ]);

        return $notice->id;
    };
    $foreign = $create($this->teammate, 0, false);
    $unread = $create($this->actor, 90, false);
    foreach (range(1, 17) as $n) {
        $create($this->actor, 15, true);
    }

    $first = $this->getJson(route('notifications.feed'))->assertOk()->assertJsonCount(15, 'items');
    $cursor = $first->json('next');
    $next = $this->getJson(route('notifications.feed', ['cursor' => $cursor]))
        ->assertOk()->assertJsonCount(3, 'items')->assertJsonPath('next', null);
    $ids = array_column([...$first->json('items'), ...$next->json('items')], 'id');
    expect(array_unique($ids))->toHaveCount(18)->not->toContain($foreign);
    $this->getJson(route('notifications.feed', ['unread' => 1]))
        ->assertOk()->assertJsonCount(1, 'items')->assertJsonPath('items.0.id', $unread);
    $this->post(route('notifications.read-all'))->assertRedirect();
    $this->getJson(route('notifications.feed', ['unread' => 1]))->assertJsonCount(0, 'items');
    expect($this->teammate->unreadNotifications()->count())->toBe(1);
});

it('rejects incomplete notification cursors without breaking the shared bell', function () {
    $invalid = (new Cursor(['id' => 'missing-date']))->encode();
    $this->getJson(route('notifications.feed', ['cursor' => $invalid]))
        ->assertUnprocessable()->assertJsonValidationErrors('cursor');
    $this->getJson(route('notifications.feed', ['notification_cursor' => $invalid]))->assertOk();
});

it('will not mark somebody else\'s notification', function () {
    $content = notifPiece();

    $this->post(route('content.comments.store', $content), ['body' => 'Punya Sari.']);

    $foreign = $this->teammate->notifications()->first();

    $this->post(route('notifications.read', $foreign->id))->assertNotFound();

    expect($foreign->fresh()->read_at)->toBeNull();
});

it('writes the database copy in the same request, even with no queue worker', function () {
    // The real queue: jobs wait in a table until a worker exists.
    config(['queue.default' => 'database']);

    $content = notifPiece();

    $this->post(route('content.comments.store', $content), ['body' => 'Tanpa worker pun lonceng harus benar.'])
        ->assertRedirect();

    // The bell's copy is already there; only the realtime push is waiting.
    expect($this->teammate->notifications()->count())->toBe(1)
        ->and(DB::table('jobs')->count())->toBeGreaterThan(0);
});
