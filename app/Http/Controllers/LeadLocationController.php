<?php

namespace App\Http\Controllers;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;

class LeadLocationController extends Controller
{
    public function __invoke(Request $request): JsonResponse
    {
        $data = $request->validate([
            'address' => ['nullable', 'required_without:city', 'string', 'min:4', 'max:200'],
            'city' => ['nullable', 'required_without:address', 'string', 'max:80'],
        ]);

        $address = Str::squish($data['address'] ?? '');
        $city = Str::squish($data['city'] ?? '');
        abort_if($address === '' && mb_strlen($city) < 3, 422);

        // Keep unit and block details in the CRM. Photon can locate the street without them.
        $street = preg_replace('/^jl(?:n)?\.?\s+/iu', 'Jalan ', $address);
        $street = preg_replace('/\s+\b(?:no|nomor)\.?\s*(?=\d)/iu', ' ', $street);
        $street = preg_replace('/[,\s]+(?:ruko|blok|lantai|unit|rt\.?\s*\d+|rw\.?\s*\d+)\b[^,]*/iu', '', $street);

        try {
            $results = $this->search($street, $city);
            // House numbers are often missing in OSM. Try just the road in the same city.
            $road = preg_replace('/\s+\d+[a-z]?(?=,|$)/iu', '', $street);
            if ($results === [] && $road !== $street && mb_strlen($road) >= 4) {
                $results = $this->search($road, $city);
            }
        } catch (ConnectionException) {
            return response()->json(['message' => 'Pencarian lokasi sedang tidak tersedia.'], 503);
        }

        return response()->json(['results' => $results]);
    }

    private function search(string $street, string $city): array
    {
        $query = $street;
        if ($city !== '' && ! Str::contains($street, $city, ignoreCase: true)) {
            $query = trim($street.', '.$city, ', ');
        }
        $url = config('services.photon.url');
        abort_unless(filled($url), 503);
        $key = 'lead-location:'.hash('sha256', $url.'|'.Str::lower($query));

        return Cache::remember($key, now()->addDay(), function () use ($query, $url) {
            $response = Http::acceptJson()->connectTimeout(2)->timeout(5)
                ->withUserAgent(config('app.name').' CRM/1.0')
                ->get($url, ['q' => $query, 'countrycode' => 'ID', 'limit' => 6]);

            $features = $response->json('features');
            abort_unless($response->successful() && is_array($features), 503);

            return collect($features)->map(fn ($feature) => $this->location($feature))
                ->filter()->unique('label')->take(5)->values()->all();
        });
    }

    /** Photon returns GeoJSON in longitude, latitude order. */
    private function location(mixed $feature): ?array
    {
        $props = data_get($feature, 'properties');
        $lng = data_get($feature, 'geometry.coordinates.0');
        $lat = data_get($feature, 'geometry.coordinates.1');
        if (! is_array($props) || ($props['countrycode'] ?? '') !== 'ID'
            || ! is_numeric($lng) || ! is_numeric($lat) || abs($lng) > 180 || abs($lat) > 90) {
            return null;
        }

        $street = trim(($props['street'] ?? '').' '.($props['housenumber'] ?? ''));
        $label = collect([
            $props['name'] ?? null, $street, $props['district'] ?? null, $props['city'] ?? null,
            $props['county'] ?? null, $props['state'] ?? null,
        ])->filter()->unique()->implode(', ');

        if ($label === '') {
            return null;
        }

        return [
            'label' => $label,
            'lat' => round((float) $lat, 6),
            'lng' => round((float) $lng, 6),
            'kind' => match ($props['type'] ?? '') {
                'house' => ! empty($props['housenumber']) || ! empty($props['name']) ? 'place' : 'street',
                'street' => 'street',
                default => 'area',
            },
        ];
    }
}
