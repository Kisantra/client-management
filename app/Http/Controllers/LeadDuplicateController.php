<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Support\LeadDuplicates;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class LeadDuplicateController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        // A preview can arrive while the person is still typing an email or a phone number.
        $fields = $request->validate([
            'editing' => ['nullable', 'integer', 'min:1'],
            'company' => ['nullable', 'string', 'max:120'],
            'email' => ['nullable', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'npwp' => ['nullable', 'string', 'max:30'],
        ]);
        $editing = isset($fields['editing']) ? Lead::findOrFail($request->integer('editing')) : null;

        return response()->json(LeadDuplicates::check($fields, $editing))
            ->header('Cache-Control', 'private, no-store');
    }
}
