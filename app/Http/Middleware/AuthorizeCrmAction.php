<?php

namespace App\Http\Middleware;

use App\Models\Letter;
use App\Support\NotificationFeed;
use App\Support\ReportTargets;
use App\Support\RolePermissions;
use Closure;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class AuthorizeCrmAction
{
    public function handle(Request $request, Closure $next): Response
    {
        if ($this->allows($request)) {
            return $next($request);
        }

        abort_unless($request->hasHeader('X-Inertia'), 403);
        $message = 'Role kamu tidak memiliki izin untuk tindakan ini.';
        Inertia::flash('toast', ['type' => 'error', 'message' => $message]);

        return ($request->isMethodSafe() ? to_route('dashboard') : back())->withErrors(['permission' => $message]);
    }

    private function allows(Request $request): bool
    {
        if ($request->routeIs('dashboard')) {
            return true;
        }
        if ($request->user()->access_role === null) {
            return false;
        }
        if ($request->routeIs('team.permissions.update')) {
            return $request->user()->is_active && $request->user()->access_role === 'admin';
        }
        if ($request->routeIs('report.targets')) {
            return ReportTargets::canEdit();
        }
        if ($request->routeIs('report.schedule-recovery')) {
            return RolePermissions::visible('reports') && RolePermissions::manages('leads');
        }
        if ($request->routeIs('install.qr')) {
            return true;
        }

        if ($request->routeIs('notifications.read-comments')) {
            return RolePermissions::visible('content');
        }
        if ($request->routeIs('notifications.*')) {
            return NotificationFeed::categories($request->user()) !== [];
        }

        $prefix = explode('.', $request->route()->getName())[0];
        $module = match ($prefix) {
            'clients' => 'leads',
            'report' => 'reports',
            default => $prefix,
        };
        if (! RolePermissions::visible($module)) {
            return false;
        }

        if ($request->routeIs('performance.video')) {
            return true;
        }
        if ($request->routeIs('report.performance*') && ! RolePermissions::visible('performance')) {
            return false;
        }
        if ($request->routeIs('leads.store') && in_array($request->input('after'), ['penawaran', 'surat'], true)
            && ! RolePermissions::manages('letters')) {
            return false;
        }
        if ($request->routeIs('letters.issue.store') && ! RolePermissions::manages('leads')) {
            $letter = $request->route('letter');
            if ($letter instanceof Letter && $letter->nextLeadStage()) {
                return false;
            }
        }

        $write = ! $request->isMethodSafe() || $request->routeIs(
            '*.create', '*.edit', 'letters.templates', 'letters.settings', 'report.export', 'report.performance.pdf',
        );

        return ! $write || RolePermissions::manages($module);
    }
}
