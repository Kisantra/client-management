<?php

namespace App\Http\Controllers;

use App\Models\Lead;
use App\Models\LeadStageEvent;
use App\Support\Attachments;
use App\Support\DayAgenda;
use App\Support\Pipeline;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Moving a lead from one stage to the next.
 *
 * Stages that stand for a document — a proposal sent, a contract agreed —
 * share the same evidence rules with the creation and editing forms.
 */
class LeadStageController extends Controller
{
    public function store(Request $request, Lead $lead): RedirectResponse
    {
        // A closed lead has to be reopened before it can move anywhere.
        abort_if($lead->isClosed(), 409);

        $stage = $request->input('stage');
        $requirement = is_string($stage) ? Pipeline::requirement($stage) : null;

        $validated = $request->validate([
            'stage' => ['required', 'string', Rule::in(Pipeline::keys()), Rule::notIn([$lead->stage])],
            ...Pipeline::fileRules($stage, $lead->stage),
        ], [
            'stage.not_in' => 'Lead ini sudah ada di tahap tersebut.',
            ...Pipeline::fileMessages($stage),
        ]);

        $from = Pipeline::label($lead->stage);

        $lead = DB::transaction(function () use ($lead, $validated, $requirement, $request) {
            $lead = $lead->lockForChange('stage');
            $lead->update([
                'stage' => $validated['stage'],
                'stage_changed_at' => DayAgenda::today(),
            ]);

            LeadStageEvent::create([
                'lead_id' => $lead->id,
                'stage' => $lead->stage,
                'entered_at' => DayAgenda::today(),
            ]);

            $files = $request->file('files', []);

            // The evidence needs somewhere to live and something to explain it.
            if ($files !== []) {
                $note = $lead->notes()->create([
                    'author' => $request->user()->name,
                    'body' => 'Pindah ke '.Pipeline::label($lead->stage).'.'
                        .($requirement ? ' '.$requirement['label'].' dilampirkan.' : ''),
                ]);

                Attachments::store($lead, $files, $note, $lead->stage);
            }

            return $lead;
        });

        $this->toast(
            $lead->displayName().' pindah ke '.Pipeline::label($lead->stage),
            'Sebelumnya di '.$from.'.',
        );

        return back();
    }
}
