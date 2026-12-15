import { Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { AttachmentList } from '@/components/leads/attachment-list';
import { AttachmentPreview } from '@/components/leads/attachment-preview';
import type { NoteFile } from '@/data/leads';
import { cn } from '@/lib/utils';

export type Attachment = { id: number; file: File; preview: string };

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 10;
const ACCEPT = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

/** Shared by the compact composer and the larger lead and stage upload fields. */
export function useAttachmentField(
    items: Attachment[],
    onChange: (items: Attachment[]) => void,
    disabled = false,
) {
    const input = useRef<HTMLInputElement>(null);
    const nextId = useRef(0);
    const [dragging, setDragging] = useState(false);
    const [problems, setProblems] = useState<string[]>([]);
    const [preview, setPreview] = useState<NoteFile>();
    const urls = useRef(new Set<string>());

    useEffect(() => {
        // A successful save can clear the selection from outside this field.
        for (const url of urls.current) {
            if (!items.some((item) => item.preview === url)) {
                URL.revokeObjectURL(url);
                urls.current.delete(url);
            }
        }
    }, [items]);

    useEffect(() => {
        const active = urls.current;

        return () => active.forEach((url) => URL.revokeObjectURL(url));
    }, []);

    const add = (files: FileList | null) => {
        if (!files?.length || disabled) {
            return;
        }

        const issues = new Set<string>();
        const accepted = [...items];

        for (const file of Array.from(files)) {
            if (accepted.length === MAX_FILES) {
                issues.add('Maksimal 10 berkas.');
                break;
            }

            if (!ACCEPT.includes(file.type)) {
                issues.add('Pilih berkas JPG, PNG, WebP, atau PDF.');
                continue;
            }

            if (!file.size || file.size > MAX_BYTES) {
                issues.add(
                    file.name + (file.size ? ' melebihi 10 MB.' : ' kosong.'),
                );
                continue;
            }

            const url = URL.createObjectURL(file);
            urls.current.add(url);
            accepted.push({ id: ++nextId.current, file, preview: url });
        }

        setProblems([...issues]);
        onChange(accepted);
    };

    const selection = items.map(({ id, file, preview }) => ({
        id,
        name: file.name,
        url: preview,
        mime: file.type,
        size: file.size,
        available: true,
    }));

    return {
        dragging,
        add,
        choose: () => input.current?.click(),
        dropProps: {
            onDragOver(event: DragEvent) {
                if (!event.dataTransfer.types.includes('Files')) {
                    return;
                }

                event.preventDefault();

                if (!disabled) {
                    setDragging(true);
                }
            },
            onDragLeave(event: DragEvent) {
                if (
                    !event.currentTarget.contains(
                        event.relatedTarget as Node | null,
                    )
                ) {
                    setDragging(false);
                }
            },
            onDrop(event: DragEvent) {
                event.preventDefault();
                setDragging(false);
                add(event.dataTransfer.files);
            },
        },
        field: (
            <>
                <input
                    ref={input}
                    type="file"
                    multiple
                    accept={ACCEPT.join(',')}
                    hidden
                    disabled={disabled}
                    onChange={(event) => {
                        add(event.target.files);
                        event.target.value = '';
                    }}
                />
                {problems.length > 0 && (
                    <p
                        role="alert"
                        className="text-xs font-semibold wrap-anywhere text-destructive"
                    >
                        {problems.join(' ')}
                    </p>
                )}
                <AttachmentList
                    files={selection}
                    onPreview={setPreview}
                    disabled={disabled}
                    onRemove={(id) => {
                        setProblems([]);
                        onChange(items.filter((item) => item.id !== id));
                    }}
                />
                {preview && (
                    <AttachmentPreview
                        files={selection}
                        initial={preview}
                        onClose={() => setPreview(undefined)}
                    />
                )}
            </>
        ),
        clear: () => {
            setProblems([]);
            setPreview(undefined);
            onChange([]);
        },
    };
}

export function AttachmentField({
    items,
    onChange,
    hint = 'Screenshot chat, kartu nama, atau dokumen awal · JPG, PNG, WebP, PDF · maks 10 MB per berkas',
    className,
}: {
    items: Attachment[];
    onChange: (items: Attachment[]) => void;
    hint?: string;
    className?: string;
}) {
    const picker = useAttachmentField(items, onChange);

    return (
        <div
            className={cn('flex min-w-0 flex-col gap-3', className)}
            {...picker.dropProps}
        >
            <button
                type="button"
                onClick={picker.choose}
                className={cn(
                    'flex flex-col items-center gap-2 rounded-lg border border-dashed px-4 py-7 text-center transition-colors',
                    picker.dragging
                        ? 'border-primary bg-primary-soft'
                        : 'border-border bg-neutral-soft/60 hover:border-primary/40 hover:bg-neutral-soft',
                )}
            >
                <span className="grid size-10 place-items-center rounded-lg bg-card text-secondary-foreground shadow-lift">
                    <Upload className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="text-[0.8438rem] font-bold">
                    Seret berkas ke sini, atau klik untuk memilih
                </span>
                <span className="text-xs text-muted-foreground">{hint}</span>
            </button>
            {picker.field}
        </div>
    );
}
