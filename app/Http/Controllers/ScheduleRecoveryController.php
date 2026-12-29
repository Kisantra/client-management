<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use App\Support\ReportDetails;
use App\Support\ReportRecoveryPriority;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

final class ScheduleRecoveryController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        $today = DayAgenda::today();
        /** @var array{leads: list<array{id: int, event_id: int, previous: ?string}>, day: string, via?: ?string} $data */
        $data = $request->validate([
            'leads' => ['required', 'array', 'list', 'max:'.ReportDetails::PAGE_SIZE],
            'leads.*' => ['required', 'array:id,event_id,previous'],
            'leads.*.id' => ['required', 'integer', 'min:1', 'distinct'],
            'leads.*.event_id' => ['required', 'integer', 'min:1', 'distinct'],
            'leads.*.previous' => ['present', 'nullable', 'date_format:Y-m-d'],
            'day' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.$today->toDateString()],
            'via' => ['nullable', 'string', Rule::in(Pipeline::followUpVia())],
        ], [
            'day.after_or_equal' => 'Pilih hari ini atau tanggal berikutnya.',
            'day.date_format' => 'Pilih tanggal yang valid.',
            'via.in' => 'Cara follow-up tidak dikenal.',
        ]);
        $selection = [];
        foreach ($data['leads'] as $row) {
            $selection[(int) $row['id']] = $row;
        }
        $day = $data['day'];
        $via = $data['via'] ?? '';

        DB::transaction(function () use ($selection, $today, $day, $via) {
            // Acquire locks in the same order even when the report is sorted by value.
            $ids = array_keys($selection);
            $records = Lead::query()->whereKey($ids)->orderBy('id')->lockForUpdate()->get();
            $events = ReportRecoveryPriority::currentEvents($today, $ids);
            $stale = [];
            foreach ($records as $record) {
                $original = $selection[$record->id];
                if (($events[$record->id] ?? null) !== (int) $original['event_id']
                    || $record->revisit_on?->toDateString() !== $original['previous']
                    || $record->closed_at?->gt($today)) {
                    $stale[] = $record->displayName();
                }
            }
            if ($stale || $records->count() !== count($ids)) {
                $subject = $stale ? implode(', ', $stale) : 'Daftar lead';
                throw ValidationException::withMessages([
                    'previous' => "$subject sudah berubah. Belum ada jadwal yang disimpan. Muat ulang daftar dan pilih kembali.",
                ]);
            }
            if ($day === $today->toDateString() && $records->contains(fn (Lead $lead) => $lead->isClosed())) {
                throw ValidationException::withMessages(['day' => 'Untuk menghubungi kembali lead di arsip, pilih tanggal setelah hari ini.']);
            }
            if ($via === '' && $records->contains(fn (Lead $lead) => ! $lead->isClosed())) {
                throw ValidationException::withMessages(['via' => 'Pilih cara follow-up untuk lead aktif.']);
            }

            foreach ($records as $record) {
                if ($record->isClosed()) {
                    $record->update(['revisit_on' => $day]);
                } else {
                    $record->scheduleFollowUp($day, $via, 'Follow-up terjadwal.', 'day');
                }
            }
        });

        $this->toast('Jadwal '.count($selection).' lead disimpan', Carbon::parse($day)->translatedFormat('j F Y'));

        return back();
    }
}
