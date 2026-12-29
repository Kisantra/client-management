<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Models\LeadFollowUp;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use App\Support\ReportRecoveryPriority;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class LeadFollowUpController extends Controller
{
    public function store(Request $request, Lead $lead): RedirectResponse
    {
        abort_if($lead->isClosed() && ! $request->has('recovery_event_id'), 409);

        $validated = $request->validate([
            'recovery_event_id' => ['sometimes', 'required', 'integer', 'min:1'],
            'scheduled_for' => ['required', 'date_format:Y-m-d', 'after_or_equal:'.DayAgenda::today()->toDateString()],
            'via' => ['required', Rule::in(Pipeline::followUpVia())],
            'note' => ['nullable', 'string', 'max:500'],
        ], [
            'scheduled_for.after_or_equal' => 'Follow-up dijadwalkan untuk hari ini atau setelahnya.',
            'via.in' => 'Cara follow-up itu tidak dikenal.',
        ]);

        DB::transaction(function () use ($lead, $validated) {
            $record = Lead::lockForUpdate()->findOrFail($lead->id);
            if (isset($validated['recovery_event_id']) && ! ReportRecoveryPriority::canSchedule($record, (int) $validated['recovery_event_id'])) {
                throw ValidationException::withMessages(['previous' => 'Status atau jadwal lead sudah berubah. Muat ulang daftar.']);
            }
            abort_if($record->isClosed(), 409);
            $record->scheduleFollowUp($validated['scheduled_for'], $validated['via'],
                trim((string) ($validated['note'] ?? '')) ?: 'Follow-up terjadwal.', 'scheduled_for');
        });

        $this->toast(
            'Follow-up dijadwalkan',
            Carbon::parse($validated['scheduled_for'])->translatedFormat('j F Y').' lewat '.$validated['via'].'.',
        );

        return back();
    }

    public function update(Request $request, Lead $lead, LeadFollowUp $followUp): RedirectResponse
    {
        abort_unless($followUp->lead_id === $lead->id, 404);

        $move = $request->has('progress') ? DayAgenda::requestedProgress($request) : null;
        $done = $move !== null ? $move === 'done'
            : (bool) $request->validate(['done' => ['required', 'boolean']])['done'];

        // Existing clients can still toggle a task. The result form always sends an action.
        $result = $request->hasAny(['outcome', 'action', 'next_on', 'next_via', 'result_note', 'revisit_on', 'next_note'])
            ? $this->result($request, $done) : null;

        $action = $result['action'] ?? 'finish';
        $actor = $request->user()->name;
        DB::transaction(function () use ($lead, $followUp, $move, $done, $result, $action, $actor) {
            $record = Lead::lockForUpdate()->findOrFail($lead->id);
            $item = LeadFollowUp::lockForUpdate()->findOrFail($followUp->id);
            if ($result !== null && ($record->isClosed() || $item->done)) {
                throw ValidationException::withMessages(['outcome' => 'Lead sudah ditutup atau hasil sudah dicatat. Muat ulang halaman untuk melihatnya.']);
            }
            abort_if($record->isClosed(), 409);
            if ($item->done && $done) {
                return;
            }

            $this->setProgress($record, $item, $move, $done, $result, $actor);
            if ($result !== null && $action === 'schedule') {
                $record->scheduleFollowUp($result['next_on'], $result['next_via'],
                    $result['next_note'] ?? config('followups.outcomes.'.$result['outcome'].'.action'), 'next_on');
            } elseif ($action === 'close') {
                $record->closeWithReason($item->outcome, $item->result_note, $result['revisit_on'] ?? null);
            }
        });

        if ($action === 'close') {
            Inertia::flash('undoLeadClosure', $lead->id);
            $this->toast('Hasil dicatat dan lead ditutup');
        } elseif ($action === 'schedule') {
            $this->toast('Hasil dicatat dan follow-up berikutnya dijadwalkan');
        } else {
            $this->toast($move !== null ? 'Follow-up dipindahkan ke '.DayAgenda::COLUMNS[$move]
                : ($done ? 'Follow-up selesai' : 'Follow-up dibuka lagi'));
        }

        return back();
    }

    /** @param  array<string, mixed>|null  $result */
    private function setProgress(Lead $record, LeadFollowUp $item, ?string $move, bool $done, ?array $result, string $actor): void
    {
        // A task can be reopened on the board. Keep the previous conversation on the lead.
        if ($item->done && $item->outcome) {
            $record->notes()->create([
                'author' => $actor,
                'body' => trim('Follow-up dibuka lagi. Hasil sebelumnya dari '.$item->completed_by
                    .' ('.$item->completed_at?->setTimezone('Asia/Makassar')->format('d/m/Y').')'
                    .' · '.$item->outcomeLabel().".\n".$item->result_note),
            ]);
        }

        $item->update([
            'started_at' => match ($move) {
                'todo' => null,
                null => $item->started_at,
                default => $item->started_at ?? now(),
            },
            'done' => $done,
            'completed_at' => $done ? now() : null,
            'completed_by' => $done ? $actor : null,
            'outcome' => $result['outcome'] ?? null,
            'result_note' => $result['result_note'] ?? null,
        ]);

        $today = DayAgenda::today();
        if ($done && $item->outcome !== 'tidak_ada_jawaban' && $item->scheduled_for->lte($today)) {
            $record->update(['last_contact_at' => $today]);
            // The first explicit response after reopening is evidence of contact.
            if ($result !== null && $item->outcome) {
                $last = $record->recoveryEvents()->latest('id')->first();
                if ($last?->kind === 'reopened') {
                    $last->appendAction($record, 'replied', $item->via);
                }
            }
        }
    }

    /** @return array<string, mixed> */
    private function result(Request $request, bool $done): array
    {
        $today = DayAgenda::today()->toDateString();
        $canClose = in_array($request->input('outcome'), ['ditolak', 'belum_butuh'], true);
        $revisit = $request->input('action') === 'close' && $request->input('outcome') === 'belum_butuh';

        return $request->validate([
            'outcome' => ['required', 'string', Rule::prohibitedIf(! $done), Rule::in(array_keys(config('followups.outcomes')))],
            'result_note' => ['nullable', 'string', 'max:500'],
            'action' => ['required', 'string', Rule::in($canClose ? ['schedule', 'finish', 'close'] : ['schedule', 'finish'])],
            'next_on' => ['required_if:action,schedule', 'prohibited_unless:action,schedule', 'nullable', 'date_format:Y-m-d', 'after_or_equal:'.$today],
            'next_via' => ['required_if:action,schedule', 'prohibited_unless:action,schedule', 'nullable', 'string', Rule::in(Pipeline::followUpVia())],
            'next_note' => ['nullable', 'prohibited_unless:action,schedule', 'string', 'max:500'],
            'revisit_on' => [Rule::prohibitedIf(! $revisit), 'nullable', 'date_format:Y-m-d', 'after:'.$today],
        ], [
            'outcome.required' => 'Pilih hasil follow-up.',
            'next_on.required_if' => 'Pilih tanggal follow-up berikutnya.',
            'next_on.after_or_equal' => 'Pilih hari ini atau tanggal setelahnya.',
            'revisit_on.after' => 'Pilih tanggal setelah hari ini.',
            'next_via.required_if' => 'Pilih cara menghubungi client.',
        ]);
    }

    public function destroy(Lead $lead, LeadFollowUp $followUp): RedirectResponse
    {
        abort_unless($followUp->lead_id === $lead->id, 404);

        $followUp->delete();

        $this->toast('Follow-up dihapus');

        return back();
    }
}
