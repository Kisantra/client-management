<?php

namespace App\Support;

/**
 * Reader for config/pipeline.php.
 *
 * Every stage fact the app needs — order, label, tolerance, and which stages
 * cannot be entered without a document — is answered from here, so a screen and
 * the rule that guards it can never hold different numbers.
 */
class Pipeline
{
    /** @return array<int, array{key: string, label: string, stalled_after_days: int}> */
    public static function stages(): array
    {
        return config('pipeline.stages');
    }

    /** @return array<int, string> */
    public static function keys(): array
    {
        return array_column(self::stages(), 'key');
    }

    /** @return array<string, string> */
    public static function labels(): array
    {
        return array_column(self::stages(), 'label', 'key');
    }

    public static function label(string $stage): string
    {
        return self::labels()[$stage] ?? $stage;
    }

    public static function threshold(string $stage): int
    {
        return (int) (array_column(self::stages(), 'stalled_after_days', 'key')[$stage] ?? 14);
    }

    /** Position in the pipeline, used to order a lead's history. */
    public static function index(string $stage): int
    {
        $at = array_search($stage, self::keys(), true);

        return $at === false ? 0 : $at;
    }

    /** @return array{label: string, hint: string}|null */
    public static function requirement(string $stage): ?array
    {
        return config('pipeline.requires_document')[$stage] ?? null;
    }

    /** @return array<string, list<string>> */
    public static function fileRules(mixed $stage, ?string $from = null): array
    {
        $required = is_string($stage) && $stage !== $from && self::requirement($stage) !== null;

        return [
            'files' => [$required ? 'required' : 'nullable', 'array', 'list', 'max:10'],
            'files.*' => ['required', 'file', 'max:10240', 'mimes:jpg,jpeg,png,webp,pdf'],
        ];
    }

    /** @return array<string, string> */
    public static function fileMessages(mixed $stage): array
    {
        $label = self::requirement(is_string($stage) ? $stage : '')['label'] ?? 'Dokumen';

        return [
            'files.required' => $label.' wajib dilampirkan untuk tahap ini.',
            'files.*.required' => 'Pilih berkas yang akan dilampirkan.',
            'files.max' => 'Maksimal 10 berkas.',
            'files.*.max' => 'Ukuran berkas maksimal 10 MB.',
            'files.*.mimes' => 'Berkas harus JPG, PNG, WebP, atau PDF.',
        ];
    }

    /** @return array<string, string> */
    public static function channels(): array
    {
        return config('pipeline.channels');
    }

    /** @return array<int, string> */
    public static function services(): array
    {
        return array_keys(self::serviceCatalog());
    }

    /**
     * Keep a retired subservice selectable only when editing its existing record.
     *
     * @param  array<string, list<string>>  $existing
     * @return array<string, list<string>>
     */
    public static function serviceCatalog(array $existing = []): array
    {
        $catalog = config('pipeline.services');
        foreach (array_intersect_key($existing, $catalog) as $main => $subs) {
            $catalog[$main] = array_values(array_unique([...$catalog[$main], ...$subs]));
        }

        return $catalog;
    }

    /** @return array<string, list<string>> */
    public static function legacyService(string $name): array
    {
        foreach (self::serviceCatalog() as $main => $subservices) {
            if ($name === $main) {
                return [$main => []];
            }
            if (in_array($name, $subservices, true)) {
                return [$main => [$name]];
            }
        }

        return [];
    }

    /** @param array<string, list<string>> $choices */
    public static function serviceSummary(array $choices): string
    {
        return collect(self::orderedChoices($choices))
            ->map(fn (array $subs, string $main) => $subs ? $main.' ('.implode(', ', $subs).')' : $main)
            ->implode(' · ');
    }

    /**
     * JSON object keys may be reordered by MySQL. Keep one display order on all screens.
     *
     * @param  array<string, list<string>>  $choices
     * @return array<string, list<string>>
     */
    public static function orderedChoices(array $choices): array
    {
        return array_replace(array_intersect_key(self::serviceCatalog(), $choices), $choices);
    }

    /**
     * Why a lead can stop, keyed by the value stored on the record.
     *
     * @return array<string, array{label: string, hint: string}>
     */
    public static function closeReasons(): array
    {
        return config('pipeline.close_reasons');
    }

    public static function closeReasonLabel(?string $reason): ?string
    {
        return $reason === null ? null : (self::closeReasons()[$reason]['label'] ?? $reason);
    }

    /** @return array<int, string> */
    public static function followUpVia(): array
    {
        return config('pipeline.follow_up_via');
    }

    /**
     * The stage list as the client needs it: label for display, tolerance so
     * screens can say "x dari y hari" without keeping their own copy.
     *
     * @return array<int, array{key: string, label: string, stalledAfterDays: int}>
     */
    public static function forClient(): array
    {
        return array_map(fn (array $stage) => [
            'key' => $stage['key'],
            'label' => $stage['label'],
            'stalledAfterDays' => (int) $stage['stalled_after_days'],
        ], self::stages());
    }
}
