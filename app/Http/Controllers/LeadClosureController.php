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

    public function destroy(Request $request, Lead $lead): RedirectResponse
    {
        $restored = DB::transaction(function () use ($lead, $request) {
            // Two team members can reopen the same archived row at once.
            $record = Lead::query()->lockForUpdate()->findOrFail($lead->id);
            if (! $record->isClosed()) {
                return null;
            }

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
                'stage_changed_at' => DayAgenda::today(),
            ]);

            LeadStageEvent::create([
                'lead_id' => $record->id,
                'stage' => $record->stage,
                'entered_at' => DayAgenda::today(),
            ]);

            // The only trace the closure leaves once its columns are cleared.
            $record->notes()->create([
                'author' => $request->user()->name,
                'body' => $history,
            ]);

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
}
