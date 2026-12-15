import { Download, Eye, FileText, ImageIcon, X } from 'lucide-react';
import { useState } from 'react';
import type { NoteFile } from '@/data/leads';
import { cn } from '@/lib/utils';

const formats: Record<string, string> = {
    'application/pdf': 'PDF',
    'image/png': 'PNG',
    'image/jpeg': 'JPG',
    'image/webp': 'WebP',
};

export function fileDetails(file: NoteFile) {
    const format = formats[file.mime] ?? 'Berkas';
    const size =
        file.size >= 1024 * 1024
            ? (file.size / (1024 * 1024)).toLocaleString('id-ID', {
                  maximumFractionDigits: 1,
              }) + ' MB'
            : Math.max(1, Math.round(file.size / 1024)) + ' KB';

    return format + ' · ' + size;
}

export function FileName({ name }: { name: string }) {
    return name.split(/(?<=_)/).map((part, index) => (
        <span key={index}>
            {index > 0 && <wbr />}
            {part}
        </span>
    ));
}

function Thumbnail({ file }: { file: NoteFile }) {
    const [failed, setFailed] = useState(false);
    const image = file.mime.startsWith('image/');
    const Icon = image ? ImageIcon : FileText;

    return (
        <span
            className={cn(
                'relative grid size-12 shrink-0 place-items-center overflow-hidden rounded-md',
                image
                    ? 'bg-neutral-soft text-muted-foreground'
                    : 'bg-primary-soft text-primary-deep',
            )}
        >
            <Icon className="size-5" strokeWidth={1.75} aria-hidden />
            {image && file.available && !failed && (
                <img
                    className="absolute inset-0 size-full bg-card object-cover"
                    src={file.url}
                    loading="lazy"
                    alt=""
                    ref={(node) => {
                        if (node?.complete && node.naturalWidth <= 1) {
                            setFailed(true);
                        }
                    }}
                    onLoad={(event) => {
                        if (event.currentTarget.naturalWidth <= 1) {
                            setFailed(true);
                        }
                    }}
                    onError={() => setFailed(true)}
                />
            )}
        </span>
    );
}

export function AttachmentList({
    files,
    onPreview,
    onRemove,
    disabled,
}: {
    files: NoteFile[];
    onPreview: (file: NoteFile) => void;
    onRemove?: (id: number) => void;
    disabled?: boolean;
}) {
    if (!files.length) {
        return null;
    }

    return (
        <ul
            className="@container flex min-w-0 flex-col gap-2"
            aria-label="Lampiran"
        >
            {files.map((file) => (
                <li
                    key={file.id}
                    className="flex min-w-0 items-center gap-1 rounded-lg border border-border bg-card pr-2 transition-colors hover:border-primary/40"
                >
                    <button
                        type="button"
                        disabled={!file.available}
                        aria-label={
                            file.available
                                ? 'Pratinjau ' + file.name
                                : file.name + ', berkas tidak tersedia'
                        }
                        title={file.name}
                        onClick={() => onPreview(file)}
                        className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-2 text-left @min-[23rem]:gap-3 @min-[23rem]:p-2.5"
                    >
                        <Thumbnail file={file} />
                        <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-[0.8438rem] leading-snug font-bold wrap-anywhere group-enabled:group-hover:text-primary-deep">
                                <FileName name={file.name} />
                            </span>
                            <span
                                className="mt-1 block text-xs text-muted-foreground"
                                data-numeric
                            >
                                {fileDetails(file)}
                                {!file.available && ' · Berkas tidak tersedia'}
                            </span>
                        </span>
                        {file.available && (
                            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-md p-1 text-xs font-bold text-primary-deep group-hover:bg-primary-soft @min-[27rem]:px-2.5 @min-[27rem]:py-2">
                                <Eye className="size-4" aria-hidden />
                                <span className="hidden @min-[27rem]:inline">
                                    Pratinjau
                                </span>
                            </span>
                        )}
                    </button>
                    {onRemove ? (
                        <button
                            type="button"
                            aria-label={'Hapus ' + file.name}
                            disabled={disabled}
                            title="Hapus dari lampiran"
                            className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-neutral-soft hover:text-foreground"
                            onClick={() => onRemove(file.id)}
                        >
                            <X className="size-4" aria-hidden />
                        </button>
                    ) : (
                        file.available && (
                            <a
                                href={file.url}
                                download={file.name}
                                aria-label={'Unduh ' + file.name}
                                title="Unduh"
                                className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-neutral-soft hover:text-foreground"
                            >
                                <Download className="size-4" aria-hidden />
                            </a>
                        )
                    )}
                </li>
            ))}
        </ul>
    );
}
