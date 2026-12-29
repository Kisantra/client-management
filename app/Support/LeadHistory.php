<?php

namespace App\Support;

use App\Models\Activity;
use App\Models\Handoff;
use App\Models\Lead;
use App\Models\Letter;
use Carbon\CarbonInterface;

/** Assemble a lead's history from the records the detail page can already read. */
final class LeadHistory
{
    /** @var list<array<string, mixed>> */
    private array $events = [];

    /**
     * @param  iterable<Letter>  $letters  Already scoped to this lead and the viewer's permissions.
     * @return list<array<string, mixed>>
     */
    public static function forLead(Lead $lead, iterable $letters): array
    {
        $history = new self;
        $history->pipeline($lead);
        $history->revisits($lead);
        $history->conversations($lead);
        foreach ($letters as $letter) {
            $history->letter($letter);
        }
        if ($lead->handoff) {
            $history->handoff($lead->handoff);
        }

        // Equal timestamps keep their business order, including multiple moves in one second.
        usort($history->events, static fn ($a, $b) => $a['sort'] <=> $b['sort']);

        return array_reverse(array_map(static function ($event) {
            unset($event['sort']);

            return $event;
        }, $history->events));
    }

    /**
     * A backfilled business date must not acquire the import's time of day.
     *
     * @param  array<string, mixed>  $data
     */
    private function add(string $kind, int $id, ?CarbonInterface $at, string $title, array $data = [], ?string $day = null): void
    {
        $local = $at?->copy()->setTimezone('Asia/Makassar');
        $date = $day ?? $local?->toDateString();
        $time = $date === $local?->toDateString() ? $local?->format('H:i:s') : null;
        $this->events[] = [
            'sort' => $date.' '.($time ?? ($kind === 'closed' ? '23:59:59' : '')),
            'id' => $kind.'-'.$id,
            'kind' => $kind,
            'date' => $date,
            'time' => $time ? substr($time, 0, 5) : null,
            'title' => $title,
            ...$data,
        ];
    }

    private function pipeline(Lead $lead): void
    {
        $first = $lead->stageEvents->first();
        $entry = $lead->entered_at->toDateString();
        $startsAtLead = $first?->stage === 'lead' && $first->entered_at->toDateString() === $entry;
        $channel = Pipeline::channels()[$lead->channel] ?? $lead->channel;
        $this->add('entry', $lead->id, $lead->created_at, 'Lead masuk dari '.$channel, [
            'detail' => $lead->source,
            'step' => $startsAtLead ? 0 : null,
        ], $entry);

        foreach ($lead->stageEvents as $index => $event) {
            if ($index === 0 && $startsAtLead) {
                continue;
            }
            $previous = $lead->stageEvents->get($index - 1);
            $reopened = $previous?->stage === $event->stage;
            $label = Pipeline::label($event->stage);
            $this->add($reopened ? 'reopened' : 'stage', $event->id, $event->created_at,
                $reopened ? 'Dibuka kembali di tahap '.$label : 'Masuk tahap '.$label,
                ['step' => $index], $event->entered_at->toDateString());
        }

        $closureLogged = RolePermissions::visible('activity') && $this->leadChanges($lead);
        if ($lead->isClosed() && ! $closureLogged) {
            $this->add('closed', $lead->id, null, 'Lead ditutup', [
                'detail' => Pipeline::closeReasonLabel($lead->closed_reason),
            ], $lead->closed_at?->toDateString());
        }

        if ($lead->contract_start && $lead->contract_months && in_array($lead->stage, Lead::SIGNED, true)
            && $lead->contract_start->lte(DayAgenda::today())) {
            $this->add('contract', $lead->id, null, 'Kontrak mulai berlaku', [
                'detail' => $lead->contract_months.' bulan',
            ], $lead->contract_start->toDateString());
        }
    }

    /** Only expose owner and closure changes. Return whether the current closure is already included. */
    private function leadChanges(Lead $lead): bool
    {
        $closureLogged = false;
        $updates = Activity::where('subject_type', 'lead')->where('subject_id', $lead->id)
            ->where('action', Activity::UPDATED)->orderBy('id')->get(['id', 'actor', 'created_at', 'diff']);
        foreach ($updates as $update) {
            $changes = collect($update->diff)->keyBy('field');
            if ($owner = $changes->get('owner')) {
                $this->add('owner', $update->id, $update->created_at, 'Penanggung jawab berubah', [
                    'actor' => $update->actor,
                    'detail' => ($owner['from'] ?: 'Belum ditugaskan').' → '.($owner['to'] ?: 'Belum ditugaskan'),
                ]);
            }
            $status = $changes->get('status')['to'] ?? null;
            if ($status === Lead::ACTIVE) {
                $closureLogged = false;
            } elseif ($status === Lead::CLOSED) {
                $closureLogged = true;
                $this->add('closed', $update->id, $update->created_at, 'Lead ditutup', [
                    'actor' => $update->actor,
                    'detail' => Pipeline::closeReasonLabel($changes->get('closed_reason')['to'] ?? null),
                ]);
            }
        }

        return $closureLogged;
    }

    private function revisits(Lead $lead): void
    {
        $audit = RolePermissions::visible('activity');
        foreach ($lead->recoveryEvents()->whereIn('kind', ['scheduled', 'contacted', 'attempted'])->orderBy('id')->get() as $event) {
            $this->add('revisit', $event->id, $audit ? $event->created_at : null,
                $event->description(), [
                    ...($audit ? ['actor' => $event->actor] : []),
                    ...($event->result_note !== null ? ['detail' => $event->result_note] : []),
                ], $event->occurred_on?->toDateString());
        }
    }

    private function conversations(Lead $lead): void
    {
        foreach ($lead->followUps->sortBy('id') as $item) {
            if ($item->created_at || ! $item->done) {
                $this->add('scheduled', $item->id, $item->created_at, 'Follow-up '.$item->via.' dijadwalkan', [
                    'followUpId' => $item->id,
                ]);
            }
            if ($item->done) {
                // Older completions have a due date but no recorded completion time.
                $this->add('completed', $item->id, $item->completed_at, 'Follow-up '.$item->via.' selesai', [
                    'followUpId' => $item->id,
                    'actor' => $item->completed_by,
                ]);
            }
        }
        foreach ($lead->notes->reverse() as $note) {
            $this->add('note', $note->id, $note->created_at, filled($note->body) ? 'Catatan' : 'Lampiran ditambahkan', [
                'actor' => $note->author, 'noteId' => $note->id,
            ]);
        }
        foreach ($lead->attachments as $file) {
            $this->add('attachment', $file->id, $file->created_at, 'Lampiran ditambahkan', [
                'file' => Attachments::toArray($file),
            ]);
        }
    }

    private function letter(Letter $letter): void
    {
        $info = ['letterId' => $letter->id, 'detail' => $letter->subject ?: $letter->template->name];
        $this->add('draft', $letter->id, $letter->created_at, 'Draf surat dibuat', [
            ...$info, 'actor' => $letter->creator?->name,
        ]);
        if ($letter->issued_at) {
            $title = 'Surat diterbitkan'.($letter->number ? ' · '.$letter->number : '');
            $this->add('issued', $letter->id, $letter->issued_at, $title, $info);
        }
        foreach ($letter->requestedDocuments as $document) {
            $this->add('received', $document->id, $document->received_at, 'Dokumen diterima', [
                'letterId' => $letter->id, 'actor' => $document->receiver?->name,
                'detail' => $document->name.($letter->number ? ' · '.$letter->number : ''),
            ]);
        }
    }

    private function handoff(Handoff $handoff): void
    {
        if ($handoff->sent_at) {
            $this->add('sent', $handoff->id, $handoff->sent_at, 'Dikirim ke Project Management');
        }
        if ($handoff->completed_at) {
            $this->add('handedOver', $handoff->id, $handoff->completed_at, 'Serah terima selesai', [
                'actor' => $handoff->completed_by, 'detail' => $handoff->pm_project_name,
            ]);
        }
        if ($handoff->withdrawn_at) {
            $this->add('withdrawn', $handoff->id, $handoff->withdrawn_at, 'Serah terima ditarik kembali');
        }
    }
}
