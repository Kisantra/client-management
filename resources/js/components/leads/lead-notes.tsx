import { ChevronRight, Paperclip } from 'lucide-react';
import { useState } from 'react';
import { AttachmentList } from '@/components/leads/attachment-list';
import { AttachmentPreview } from '@/components/leads/attachment-preview';
import { NoteComposer } from '@/components/leads/note-composer';
import { longDate } from '@/data/leads';
import type { LeadNote, NoteFile } from '@/data/leads';
import { useInitials } from '@/hooks/use-initials';
import { usePermissions } from '@/hooks/use-permissions';

export function LeadNotes({
    leadId,
    notes,
}: {
    leadId: number;
    notes: LeadNote[];
}) {
    const can = usePermissions();
    const initials = useInitials();
    const [preview, setPreview] = useState<NoteFile>();
    const gallery = notes
        .flatMap((note) => note.files)
        .filter((file) => file.available);

    return (
        <section
            aria-labelledby="lead-notes-heading"
            className="min-w-0 rounded-xl border border-border bg-card p-4 shadow-lift sm:p-6"
        >
            <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2
                    id="lead-notes-heading"
                    className="text-base font-extrabold tracking-[-0.02em]"
                >
                    Catatan
                </h2>
                {gallery.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setPreview(gallery[0])}
                        className="inline-flex items-center gap-1.5 rounded-md bg-primary-soft px-2.5 py-2 text-xs font-bold text-primary-deep hover:bg-accent"
                        aria-label={'Lihat ' + gallery.length + ' lampiran'}
                    >
                        <Paperclip className="size-3.5" aria-hidden />
                        {gallery.length} lampiran
                        <ChevronRight className="size-3.5" aria-hidden />
                    </button>
                )}
            </header>
            {can('leads') && <NoteComposer leadId={leadId} />}
            {notes.length === 0 ? (
                <p className="mt-5 text-center text-[0.8438rem] text-muted-foreground">
                    Belum ada catatan untuk lead ini.
                </p>
            ) : (
                <ul className="mt-1 divide-y divide-border">
                    {notes.map((note) => (
                        <li key={note.id} className="min-w-0 py-5 last:pb-0">
                            <div className="flex items-center gap-2.5">
                                <span
                                    aria-hidden
                                    className="grid size-8 shrink-0 place-items-center rounded-full bg-neutral-soft text-xs font-bold text-secondary-foreground"
                                >
                                    {initials(note.author)}
                                </span>
                                <p className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                                    <span className="text-[0.8438rem] font-bold wrap-anywhere">
                                        {note.author}
                                    </span>
                                    <time
                                        className="text-xs text-muted-foreground"
                                        dateTime={note.at}
                                    >
                                        {longDate(note.at)}
                                    </time>
                                </p>
                            </div>
                            <div className="mt-2 grid min-w-0 gap-2.5 sm:pl-[2.625rem]">
                                {note.body && (
                                    <p className="text-[0.8438rem] leading-relaxed wrap-anywhere whitespace-pre-wrap text-secondary-foreground">
                                        {note.body}
                                    </p>
                                )}
                                <AttachmentList
                                    files={note.files}
                                    onPreview={setPreview}
                                />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {preview && (
                <AttachmentPreview
                    files={gallery}
                    initial={preview}
                    onClose={() => setPreview(undefined)}
                />
            )}
        </section>
    );
}
