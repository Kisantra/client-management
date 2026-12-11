<?php

namespace App\Http\Middleware;

use App\Models\Content;
use App\Models\ContentIdea;
use App\Models\Lead;
use App\Models\Letter;
use App\Models\User;
use App\Support\ContentPlan;
use App\Support\Pipeline;
use App\Support\ProjectManagement;
use App\Support\Team;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Middleware;
use Inertia\Support\SessionKey;
use Kisantra\Sso\Sso;
use Symfony\Component\HttpFoundation\Response;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Keep a flashed message alive through a prefetch.
     *
     * Rendering a page consumes the flash, and a prefetch renders a page the
     * user has not asked for yet — hovering a link after saving would eat the
     * confirmation before the real visit could show it. A guess must not spend
     * what the next visit is owed.
     */
    public function handle(Request $request, Closure $next, ...$args): Response
    {
        $flashed = $request->prefetch() ? Inertia::getFlashed($request) : [];

        $response = parent::handle($request, $next, ...$args);

        if ($flashed !== [] && $request->hasSession()) {
            $request->session()->flash(SessionKey::FLASH_DATA, $flashed);
        }

        return $response;
    }

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        /*
         | Read once for whichever prop asks first, and held by this request
         | rather than by the class: a static memo outlives the request inside
         | a queue worker and starts handing out yesterday's roster.
         */
        $members = null;
        $team = function () use ($request, &$members) {
            if ($members === null) {
                $members = $request->user() ? Team::members() : [];
            }

            return $members;
        };

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            /* The name under the icon once the app is on a phone. */
            'shortName' => config('app.short_name'),
            'auth' => [
                'user' => $request->user(),
            ],

            // Where name, email, and password live while Kisantra Platform
            // handles sign-in; null while this app keeps its own accounts.
            'platformAccount' => Sso::handlesLogin() ? Sso::url('settings/profile') : null,

            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',

            /*
             | The pipeline itself, so no screen keeps its own copy of the
             | stages, their tolerances, or which of them cannot be entered
             | without a document. config/pipeline.php is the only source.
             */
            'pipeline' => [
                'stages' => Pipeline::forClient(),
                'requirements' => (object) config('pipeline.requires_document'),
                'channels' => (object) Pipeline::channels(),
                'followUpVia' => Pipeline::followUpVia(),
                'services' => Pipeline::services(),
                'closeReasons' => Pipeline::closeReasons(),
                /* Whether signing a lead hands it to Project Management. */
                'handoff' => ProjectManagement::enabled(),
            ],

            /*
             | config/content.php, the same way. Named apart from the `content`
             | prop a page may carry, so a piece's own record can never shadow
             | the plan it is read against.
             */
            'contentPlan' => ContentPlan::forClient(),

            // Sidebar badges: what each module actually holds right now.
            'counts' => fn () => $request->user() ? [
                /* What the Leads page opens on: running clients live on the
                   Client page, so counting them here inflates the badge. */
                'leads' => Lead::active()->where('stage', '!=', Lead::GRADUATED)->count(),
                /* Deal counts too, because the Client page holds both — a
                   rail badge that disagrees with the page behind it is a
                   broken promise, not a second opinion. */
                'clients' => Lead::active()->whereIn('stage', ['deal', 'client'])->count(),
                // Still in production: everything not yet live.
                'content' => Content::where('status', '!=', Content::PUBLISHED)->count(),
                // Written down and still waiting for a date.
                'ideas' => ContentIdea::whereNull('content_id')->count(),
                // Letters begun and not yet issued.
                'letters' => Letter::query()->where('status', Letter::DRAFT)->count(),
                // Everyone the work knows: accounts and the names it carries.
                'team' => count($team()),
            ] : null,

            /*
             | Who may be put down as PJ. Shared rather than passed per page
             | because the picker appears on the lead form and, through a
             | dialog and a sheet, on the content calendar too — threading the
             | same list through three layers is how two of them drift apart.
             */
            'team' => fn () => $request->user() ? $team() : null,

            /*
             | The bell: the newest of what happened while you were not
             | looking, and how much of it is still unread. Reverb pushes the
             | live update; this is what a fresh page load starts from.
             */
            'notifications' => fn () => $request->user() ? [
                'items' => $request->user()
                    ->notifications()
                    ->latest()
                    ->limit(15)
                    ->get()
                    ->map(fn ($notification) => [
                        'id' => $notification->id,
                        'data' => $notification->data,
                        'readAt' => $notification->read_at?->toIso8601String(),
                        'at' => $notification->created_at->toIso8601String(),
                    ])
                    ->all(),
                'unread' => $request->user()->unreadNotifications()->count(),
            ] : null,

        ];
    }
}
