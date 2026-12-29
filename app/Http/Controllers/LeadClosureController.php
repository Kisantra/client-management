<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

/**
 * Stopping a lead, and starting it again.
 *
 * Closing does not move the lead: it keeps the stage it died at, so the funnel
 * can still say where leads are lost. What changes is that its clock stops and
 * it leaves the board.
 */
class LeadClosureController extends Controller
{
    public function store(Request $request, Lead $lead): RedirectResponse
    {
        abort_if($lead->isClosed(), 409);

        $validated = $request->validate([
            'reason' => ['required', Rule::in(array_keys(Pipeline::closeReasons()))],
            'note' => ['nullable', 'string', 'max:500'],
            'revisit_on' => ['nullable', 'prohibited_unless:reason,belum_butuh', 'date_format:Y-m-d', 'after:'.DayAgenda::today()->toDateString()],
        ], [
            'revisit_on.after' => 'Pilih tanggal setelah hari ini.',
            'reason.required' => 'Pilih alasan lead ini tidak dilanjutkan.',
            'reason.in' => 'Alasan itu tidak dikenal.',
        ]);

        $lead = DB::transaction(function () use ($lead, $validated) {
            $lead = $lead->lockForChange('reason');
            $lead->closeWithReason($validated['reason'], $validated['note'] ?? null, $validated['revisit_on'] ?? null);

            return $lead;
        });

        $this->toast(
            $lead->displayName().' ditutup',
            Pipeline::closeReasonLabel($validated['reason'])
                .' · terakhir di tahap '.Pipeline::label($lead->stage).'.',
        );
        Inertia::flash('undoLeadClosure', $lead->id);

        return back();
    }

    public function revisit(Request $request, Lead $lead): RedirectResponse
    {
        $today = DayAgenda::today();
        $data = $request->validate([
            'event_id' => ['sometimes', 'integer', 'min:1'],
            'closed_at' => ['present', 'nullable', 'date_format:Y-m-d'],
            'previous' => ['present', 'nullable', 'date_format:Y-m-d'],
            'revisit_on' => ['required', 'date_format:Y-m-d', 'after:'.$today->toDateString(), 'different:previous'],
        ], [
            'revisit_on.required' => 'Pilih tanggal untuk menghubungi kembali.',
            'revisit_on.after' => 'Pilih tanggal setelah hari ini.',
            'revisit_on.different' => 'Pilih tanggal yang berbeda dari jadwal saat ini.',
        ]);

        DB::transaction(function () use ($lead, $data, $today) {
            $record = Lead::query()->lockForUpdate()->find($lead->id);
            if (! $record || ! $record->isClosed() || $record->closed_reason !== 'belum_butuh'
                || $record->closed_at?->gt($today) || $record->closed_at?->toDateString() !== $data['closed_at']
                || $record->revisit_on?->toDateString() !== $data['previous']
                || (isset($data['event_id']) && $record->recoveryEvents()->max('id') !== (int) $data['event_id'])) {
                throw ValidationException::withMessages([
                    'previous' => 'Status atau jadwal lead sudah berubah. Muat ulang daftar sebelum menyimpan.',
                ]);
            }

            $record->update(['revisit_on' => $data['revisit_on']]);
        });

        $this->toast('Jadwal hubungi kembali disimpan', $lead->displayName().' · '.Carbon::parse($data['revisit_on'])->format('d/m/Y'));

        return back();
    }

    public function contact(Request $request, Lead $lead): RedirectResponse
    {
        $today = DayAgenda::today();
        // Previously opened forms send only the method and the latest event ID.
        $withResult = $request->hasAny(['outcome', 'result_note', 'action', 'next_on', 'next_via', 'revisit_on']);
        $actions = match ($request->input('outcome')) {
            'tidak_ada_jawaban' => ['revisit'],
            'ditolak' => ['decline'],
            default => ['record', 'revisit', 'reopen', 'followup'],
        };

        $data = $request->validate([
            'event_id' => ['required', 'integer', 'min:1'],
            'via' => ['required', 'string', Rule::in(Pipeline::followUpVia())],
            'outcome' => [Rule::requiredIf($withResult), 'string', Rule::in(array_keys(config('followups.outcomes')))],
            'result_note' => ['nullable', 'string', 'max:500'],
            'action' => [Rule::requiredIf($withResult), 'string', Rule::in($actions)],
            'revisit_on' => ['required_if:action,revisit', 'prohibited_unless:action,revisit', 'nullable', 'date_format:Y-m-d', 'after:'.$today->toDateString()],
            'next_on' => ['required_if:action,followup', 'prohibited_unless:action,followup', 'nullable', 'date_format:Y-m-d', 'after_or_equal:'.$today->toDateString()],
            'next_via' => ['required_if:action,followup', 'prohibited_unless:action,followup', 'nullable', 'string', Rule::in(Pipeline::followUpVia())],
        ], [
            'revisit_on.after' => 'Pilih tanggal setelah hari ini.',
            'revisit_on.required_if' => 'Pilih tanggal hubungi kembali.',
            'next_on.required_if' => 'Pilih tanggal follow-up.',
            'next_on.after_or_equal' => 'Pilih hari ini atau tanggal berikutnya.',
            'next_via.required_if' => 'Pilih cara follow-up.',
            'action.in' => 'Langkah berikutnya tidak sesuai dengan hasil kontak.',
            'result_note.max' => 'Catatan maksimal 500 karakter.',
        ]);
        $action = $data['action'] ?? 'record';
        $outcome = $data['outcome'] ?? null;

        DB::transaction(function () use ($lead, $request, $data, $action, $outcome, $today) {
            $record = Lead::query()->lockForUpdate()->findOrFail($lead->id);
            $event = $record->recoveryEvents()->latest('id')->first();
            if (! $record->isClosed() || $record->closed_reason !== 'belum_butuh' || $record->closed_at?->gt($today)
                || ! $event || $event->id !== (int) $data['event_id'] || ! in_array($event->kind, ['closed', 'scheduled'], true)) {
                throw ValidationException::withMessages(['previous' => 'Status atau kontak sudah berubah. Muat ulang daftar.']);
            }
            if ($action === 'revisit' && $record->revisit_on?->toDateString() === $data['revisit_on']) {
                throw ValidationException::withMessages(['revisit_on' => 'Pilih tanggal yang berbeda dari jadwal saat ini.']);
            }
            if (in_array($action, ['reopen', 'followup'], true) && in_array($record->stage, Lead::SIGNED, true)) {
                throw ValidationException::withMessages(['action' => 'Periksa kontrak di detail lead sebelum membuka kembali.']);
            }

            $answered = $outcome !== 'tidak_ada_jawaban';
            $event->appendAction($record, $answered ? 'contacted' : 'attempted', $data['via'], $outcome, $data['result_note'] ?? null);
            if ($answered) {
                $record->last_contact_at = $today;
            }
            if ($action === 'revisit') {
                $record->update(['revisit_on' => $data['revisit_on']]);
            } elseif ($action === 'decline') {
                // Keep the original closure snapshot as the start of this recovery cycle.
                $record->update(['closed_reason' => 'ditolak', 'revisit_on' => null]);
            } elseif ($action === 'reopen' || $action === 'followup') {
                $this->reopen($record, $request->user()->name, $today);
                if ($action === 'followup') {
                    $record->scheduleFollowUp($data['next_on'], $data['next_via'],
                        config("followups.outcomes.$outcome.action"), 'next_on');
                }
            } else {
                $record->save();
            }
        });

        $this->toast(match ($action) {
            'revisit' => 'Hasil dicatat dan jadwal diperbarui',
            'reopen' => 'Hasil dicatat dan lead dibuka kembali',
            'followup' => 'Lead kembali aktif dan follow-up dijadwalkan',
            'decline' => 'Penolakan dicatat dan recovery diakhiri',
            default => 'Kontak dicatat',
        }, $lead->displayName().' · '.$data['via']);

        return back();
    }

    public function destroy(Request $request, Lead $lead): RedirectResponse
    {
        $restored = DB::transaction(function () use ($lead, $request) {
            // Two team members can reopen the same archived row at once.
            $record = Lead::query()->lockForUpdate()->findOrFail($lead->id);
            if (! $record->isClosed()) {
                return null;
            }

            $this->reopen($record, $request->user()->name, DayAgenda::today());

            return $record;
        });

        if (! $restored) {
            $this->toast('Lead ini sudah aktif.', type: 'info');

            return back();
        }

        $this->toast(
            $restored->displayName().' dibuka lagi',
            'Kembali ke tahap '.Pipeline::label($restored->stage).'. Hitungan hari dimulai kembali.',
        );
        Inertia::flash('restoredLead', $restored->id);

        return back();
    }

    /** Both callers hold the lead lock until the entire change is committed. */
    private function reopen(Lead $record, string $actor, Carbon $today): void
    {
        $reason = Pipeline::closeReasonLabel($record->closed_reason);
        $date = null;
        if ($record->closed_at) {
            $closedAt = Carbon::parse($record->closed_at);
            $closedAt->locale('id');
            $date = $closedAt->translatedFormat('j F Y');
        }
        $history = 'Dibuka lagi. Sebelumnya ditutup'
            .($date ? ' pada '.$date : '')
            .($reason ? ' karena '.mb_strtolower($reason) : '').'.';
        if (filled($record->closed_note)) {
            $history .= "\n".$record->closed_note;
        }

        /*
         | Reopening restarts the clock. A lead parked for three months was
         | not being ignored, so it must not come back already stalled — and
         | the stage gets a fresh entry so its history stays readable.
         */
        $record->update([
            'status' => Lead::ACTIVE,
            'closed_reason' => null,
            'closed_note' => null,
            'closed_at' => null,
            'revisit_on' => null,
            'stage_changed_at' => $today,
        ]);

        LeadStageEvent::create([
            'lead_id' => $record->id,
            'stage' => $record->stage,
            'entered_at' => $today,
        ]);

        // Keep the original note available alongside the structured recovery history.
        $record->notes()->create([
            'author' => $actor,
            'body' => $history,
        ]);
    }
}
