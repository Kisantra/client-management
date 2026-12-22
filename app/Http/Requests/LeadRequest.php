<?php

namespace App\Http\Requests;

use App\Models\Lead;
use App\Support\DayAgenda;
use App\Support\LeadDuplicates;
use App\Support\Pipeline;
use App\Support\RolePermissions;
use App\Support\Team;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LeadRequest extends FormRequest
{
    protected function prepareForValidation(): void
    {
        $services = $this->input('services');
        if (! is_array($services)) {
            return;
        }

        foreach ($services as $index => $group) {
            if (is_array($group['custom'] ?? null)) {
                $services[$index]['custom'] = array_map(
                    fn ($name) => is_string($name) ? Str::squish($name) : $name,
                    $group['custom'],
                );
            }
        }
        $this->merge(['services' => $services]);
    }

    /** @return array<string, list<mixed>> */
    public function rules(): array
    {
        /** @var Lead|null $lead */
        $lead = $this->route('lead');
        $catalog = Pipeline::serviceCatalog($lead?->serviceChoices() ?? []);
        $allowed = [...array_keys($catalog), ...array_merge(...array_values(Pipeline::serviceCatalog()))];
        $reserved = array_map('mb_strtolower', ['semua', ...array_keys($catalog), ...array_merge(...array_values($catalog))]);
        if ($lead && ! $lead->service_choices) {
            $allowed[] = $lead->service;
        }

        return [
            'entity' => ['nullable', 'string', Rule::in(['PT', 'CV', 'UD', 'Koperasi', 'Perorangan'])],
            'company' => ['required', 'string', 'max:120'],
            'pic' => ['nullable', 'string', 'max:80'],
            'pic_role' => ['nullable', 'string', 'max:80'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'npwp' => ['nullable', 'string', 'max:30'],
            'duplicate_confirmation' => ['nullable', 'string', 'max:64'],

            'address' => ['nullable', 'string', 'max:200'],
            'city' => ['nullable', 'string', 'max:80'],
            'office_lat' => ['nullable', 'numeric', 'between:-90,90', 'required_with:office_lng,office_precision'],
            'office_lng' => ['nullable', 'numeric', 'between:-180,180', 'required_with:office_lat'],
            'office_precision' => ['nullable', 'string', Rule::in(['area', 'street'])],

            'channel' => ['required', Rule::in(array_keys(Pipeline::channels()))],
            'source' => ['nullable', 'string', 'max:120'],
            // The piece on the calendar the source names, when it is one.
            'content_id' => [Rule::excludeIf(! RolePermissions::visible('content')), 'nullable', 'integer', Rule::exists('contents', 'id')],
            'entered_at' => ['required', 'date', 'before_or_equal:'.DayAgenda::today()->toDateString()],

            // Older forms submit one name. Do not allow arbitrary new categories through that path.
            'service' => ['required_without:services', 'prohibits:services', 'string', 'max:80', Rule::in($allowed)],
            'services' => ['required_without:service', 'array', 'list', 'min:1', 'max:'.count($catalog)],
            'services.*' => ['array:main,subservices,custom'],
            'services.*.main' => ['required', 'string', 'distinct:strict', Rule::in(array_keys($catalog))],
            'services.*.subservices' => ['sometimes', 'array', 'list'],
            'services.*.subservices.*' => [
                'string', 'distinct:strict',
                function ($attribute, $value, $fail) use ($catalog) {
                    $index = explode('.', $attribute)[1];
                    $main = $this->input("services.$index.main");
                    if (! is_string($main) || ! in_array($value, $catalog[$main] ?? [], true)) {
                        $fail('Pilih sublayanan yang sesuai dengan layanan utama.');
                    }
                },
            ],
            'services.*.custom' => ['sometimes', 'array', 'list'],
            'services.*.custom.*' => [
                'bail', 'required', 'string', 'max:80', 'distinct:ignore_case',
                function ($attribute, $value, $fail) use ($reserved) {
                    if (in_array(mb_strtolower($value), $reserved, true)) {
                        $fail('Nama ini sudah digunakan. Pilih dari daftar atau tulis nama lain.');
                    }
                },
            ],
            'value' => ['nullable', 'integer', 'min:0', 'max:1000000000000'],
            // Empty for a client engaged on the spot, with no term to run out.
            'contract_months' => ['nullable', 'integer', 'min:1', 'max:120'],
            'contract_start' => ['nullable', 'date', 'required_with:contract_months'],
            'note' => ['nullable', 'string', 'max:2000'],

            'stage' => ['required', 'string', Rule::in(Pipeline::keys())],
            'owner' => ['nullable', 'string', 'max:80', Team::availableOwner('leads', $lead?->owner)],

            ...Pipeline::fileRules($this->input('stage'), $lead?->stage),
        ];
    }

    public function messages(): array
    {
        return [
            'entity.in' => 'Pilih badan usaha yang tersedia atau kosongkan pilihan.',
            'company.required' => 'Nama client wajib diisi.',
            'pic.max' => 'Nama PIC maksimal 80 karakter.',
            'channel.required' => 'Pilih dari mana lead ini datang.',
            'channel.in' => 'Channel itu tidak dikenal.',
            'service.required_without' => 'Pilih minimal satu layanan utama.',
            'service.in' => 'Pilih layanan yang tersedia.',
            'services.required_without' => 'Pilih minimal satu layanan utama.',
            'services.min' => 'Pilih minimal satu layanan utama.',
            'services.*.main.in' => 'Pilih layanan utama yang tersedia.',
            'services.*.main.distinct' => 'Layanan utama tidak boleh dipilih dua kali.',
            'services.*.subservices.*.distinct' => 'Sublayanan tidak boleh dipilih dua kali.',
            'services.*.custom.*.required' => 'Isi nama sublayanan.',
            'services.*.custom.*.max' => 'Nama sublayanan maksimal 80 karakter.',
            'services.*.custom.*.distinct' => 'Nama sublayanan sudah ditambahkan.',
            'value.max' => 'Estimasi nilai maksimal Rp1.000.000.000.000.',
            'email.email' => 'Format email belum benar.',
            'entered_at.before_or_equal' => 'Tanggal masuk tidak boleh di masa depan.',
            'contract_months.min' => 'Durasi kontrak minimal 1 bulan.',
            'contract_months.max' => 'Durasi kontrak maksimal 120 bulan.',
            'contract_start.required_with' => 'Pilih tanggal mulai kontraknya.',
            ...Pipeline::fileMessages($this->input('stage')),
        ];
    }

    /** Recheck at write time, even if the live lookup failed or has not finished. */
    public function checkDuplicates(?Lead $editing = null): void
    {
        $result = LeadDuplicates::check($this->validated(), $editing);
        if ($result['confirmation'] === null
            || hash_equals($result['confirmation'], $this->validated('duplicate_confirmation') ?? '')) {
            return;
        }

        if ($this->hasHeader('X-Inertia')) {
            Inertia::flash('leadDuplicates', $result);
        }

        throw ValidationException::withMessages([
            'duplicates' => 'Ada data yang sama. Periksa kemungkinan duplikat sebelum menyimpan.',
        ]);
    }

    /** @return array<string, mixed> */
    public function columns(): array
    {
        return collect($this->validated())
            ->except(['files', 'note', 'services', 'duplicate_confirmation'])
            ->merge($this->serviceColumns())
            ->when($this->has('office_lat'), fn ($fields) => $fields->put('office_precision', $this->input('office_precision')))
            ->put('value', (int) $this->input('value', 0))
            // A start date means nothing without a term to start.
            ->put('contract_start', $this->filled('contract_months') ? $this->date('contract_start') : null)
            ->all();
    }

    /** @return array<string, mixed> */
    private function serviceColumns(): array
    {
        /** @var Lead|null $lead */
        $lead = $this->route('lead');
        if (! $this->has('services')) {
            $name = $this->validated('service');
            if ($lead && $lead->service === $name && $lead->service_choices) {
                return [];
            }

            return ['service_choices' => Pipeline::legacyService($name) ?: null];
        }

        // Catalogue order makes the same combination one group regardless of click order.
        /** @var list<array{main:string, subservices?:list<string>, custom?:list<string>}> $services */
        $services = $this->validated('services');
        $selected = collect($services)->keyBy('main');
        $choices = [];
        $existing = $lead?->serviceChoices() ?? [];
        foreach (Pipeline::serviceCatalog($existing) as $main => $options) {
            if ($selected->has($main)) {
                $choices[$main] = [
                    ...array_intersect($options, $selected[$main]['subservices'] ?? []),
                    ...($selected[$main]['custom'] ?? []),
                ];
            }
        }

        if ($existing === $choices) {
            return [];
        }

        return [
            'service' => implode(' + ', array_keys($choices)),
            'service_choices' => $choices,
        ];
    }
}
