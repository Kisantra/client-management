import { router } from '@inertiajs/react';
import { LoaderCircle, Paperclip, Send, Upload } from 'lucide-react';
import { useState } from 'react';
import { useAttachmentField } from '@/components/leads/attachment-field';
import type { Attachment } from '@/components/leads/attachment-field';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { store as storeNote } from '@/routes/leads/notes';

export function NoteComposer({
    leadId,
    onSaved,
}: {
    leadId: number;
    onSaved: () => void;
}) {
    const [body, setBody] = useState('');
    const [files, setFiles] = useState<Attachment[]>([]);
    const [saving, setSaving] = useState(false);
    const [progress, setProgress] = useState(0);
    const [failed, setFailed] = useState<string | null>(null);
    const picker = useAttachmentField(files, setFiles, saving);
    const empty = body.trim() === '' && files.length === 0;

    const submit = (event: React.FormEvent) => {
        event.preventDefault();

        if (empty || saving) {
            return;
        }

        router.post(
            storeNote(leadId).url,
            { body: body.trim(), files: files.map((item) => item.file) },
            {
                forceFormData: true,
                preserveScroll: true,
                onStart: () => {
                    setSaving(true);
                    setProgress(0);
                    setFailed(null);
                },
                onProgress: (event) => setProgress(event?.percentage ?? 0),
                onFinish: () => setSaving(false),
                onSuccess: () => {
                    setBody('');
                    picker.clear();
                    onSaved();
                },
                onError: (errors) =>
                    setFailed(
                        Object.values(errors)[0] ??
                            'Catatan tidak bisa disimpan.',
                    ),
                onNetworkError: () => {
                    setFailed(
                        'Catatan belum tersimpan. Periksa koneksi dan coba lagi.',
                    );

                    return false;
                },
            },
        );
    };

    return (
        <form
            {...picker.dropProps}
            onSubmit={submit}
            className={cn(
                '@container relative rounded-lg border border-input transition-colors focus-within:border-ring/70',
                picker.dragging && 'border-dashed border-primary',
            )}
        >
            <label htmlFor="note-body" className="sr-only">
                Catatan baru
            </label>
            <Textarea
                id="note-body"
                value={body}
                disabled={saving}
                maxLength={2000}
                onChange={(event) => setBody(event.target.value)}
                onPaste={(event) => {
                    if (event.clipboardData.files.length) {
                        event.preventDefault();
                        picker.add(event.clipboardData.files);
                    }
                }}
                placeholder="Tulis hasil percakapan, kesepakatan, atau hal yang perlu diingat…"
                className="min-h-20 resize-y border-0 px-3.5 py-3 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
            />
            <div className="mx-2.5 flex flex-col gap-2 has-[ul,p]:mb-2.5">
                {picker.field}
                {failed && (
                    <p
                        role="alert"
                        className="text-xs font-semibold text-destructive"
                    >
                        {failed}
                    </p>
                )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-1 rounded-b-lg border-t border-border bg-neutral-soft/40 p-2">
                <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    aria-label="Lampirkan berkas"
                    title="JPG, PNG, WebP atau PDF · Maksimal 10 berkas, 10 MB per berkas"
                    disabled={saving || files.length === 10}
                    onClick={picker.choose}
                    className="gap-1.5 px-2 text-[0.8438rem] font-bold text-primary-deep hover:text-primary-deep"
                >
                    <Paperclip aria-hidden />
                    <span>
                        Lampirkan
                        <span className="hidden @min-[23rem]:inline">
                            {' '}
                            berkas
                        </span>
                    </span>
                </Button>
                <span
                    className="mr-auto hidden text-xs text-muted-foreground @min-[32rem]:inline"
                    data-numeric
                >
                    {files.length
                        ? files.length + ' / 10 berkas'
                        : 'Gambar atau PDF · Maks. 10 MB'}
                </span>
                <Button
                    type="submit"
                    size="sm"
                    disabled={empty || saving}
                    className="gap-1.5 px-2 text-[0.8438rem] font-bold"
                >
                    {saving ? (
                        <LoaderCircle
                            className="animate-spin motion-reduce:animate-none"
                            aria-hidden
                        />
                    ) : (
                        <Send aria-hidden />
                    )}
                    {saving ? (
                        files.length && progress < 100 ? (
                            progress + '%'
                        ) : (
                            'Menyimpan…'
                        )
                    ) : (
                        <span>
                            Simpan
                            <span className="hidden @min-[20rem]:inline">
                                {' '}
                                catatan
                            </span>
                        </span>
                    )}
                </Button>
            </div>
            {picker.dragging && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 rounded-lg bg-primary-soft/95 text-sm font-bold text-primary-deep">
                    <Upload className="size-4" aria-hidden /> Lepaskan untuk
                    melampirkan
                </div>
            )}
        </form>
    );
}
