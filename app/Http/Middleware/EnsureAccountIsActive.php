<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class EnsureAccountIsActive
{
    public function handle(Request $request, Closure $next): Response
    {
        // Fortify loads pending two-factor challenges directly by ID.
        $challenge = $request->session()->get('login.id');
        if ($request->user()?->is_active === false ||
            ($challenge && ! User::whereKey($challenge)->where('is_active', true)->exists())) {
            Auth::logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return to_route('login')->withErrors(['email' => 'Akun tidak aktif. Hubungi pengelola tim.']);
        }

        return $next($request);
    }
}
