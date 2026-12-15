import {
    ChevronLeft,
    ChevronRight,
    Download,
    ExternalLink,
    FileQuestion,
    X,
    ZoomIn,
    ZoomOut,
} from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { FileName, fileDetails } from '@/components/leads/attachment-list';
import { Loading, PdfPreview } from '@/components/leads/pdf-preview';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import type { NoteFile } from '@/data/leads';

type PreviewProps = {
    files: NoteFile[];
    initial: NoteFile;
    onClose: () => void;
};

export function AttachmentPreview({ files, initial, onClose }: PreviewProps) {
    const [index, setIndex] = useState(() =>
        files.findIndex((item) => item.id === initial.id),
    );
    const [zoom, setZoom] = useState(100);
    const [failed, setFailed] = useState(false);
    const markFailed = useCallback(() => setFailed(true), []);
    const file = files[index];
    const previousFocus = useRef<HTMLElement | null>(null);
    const move = (offset: number) => {
        const next = index + offset;

        if (next < 0 || next >= files.length) {
            return;
        }

        setIndex(next);
        setZoom(100);
        setFailed(false);
    };

    if (!file) {
        return null;
    }

    const canPreview =
        file.mime === 'application/pdf' || file.mime.startsWith('image/');

    return (
        <Dialog
            open
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <DialogContent
                showCloseButton={false}
                className="flex h-[92dvh] max-h-[calc(100dvh-1rem)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden rounded-xl bg-card p-0 sm:max-w-5xl sm:p-0"
                onOpenAutoFocus={(event) => {
                    previousFocus.current =
                        document.activeElement as HTMLElement;
                    event.preventDefault();
                    (event.currentTarget as HTMLElement).focus();
                }}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    previousFocus.current?.focus({ preventScroll: true });
                }}
                onKeyDown={(event) => {
                    if (
                        event.key === 'ArrowLeft' ||
                        event.key === 'ArrowRight'
                    ) {
                        if (
                            zoom > 100 &&
                            event.target instanceof HTMLElement &&
                            event.target.tabIndex === 0 &&
                            event.target.scrollWidth > event.target.clientWidth
                        ) {
                            return;
                        }

                        event.preventDefault();
                        move(event.key === 'ArrowLeft' ? -1 : 1);
                    }
                }}
            >
                <header className="flex shrink-0 items-center gap-1 border-b border-border py-3 pr-2 pl-4 sm:gap-2 sm:pr-4 sm:pl-5">
                    <div className="min-w-0 flex-1" aria-live="polite">
                        <DialogTitle
                            className="line-clamp-3 text-sm leading-snug font-bold wrap-anywhere sm:line-clamp-2 sm:text-base"
                            title={file.name}
                        >
                            <FileName name={file.name} />
                        </DialogTitle>
                        <DialogDescription className="mt-1 text-xs">
                            {fileDetails(file)}
                        </DialogDescription>
                    </div>
                    <Button asChild variant="ghost" size="icon">
                        <a
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Buka di tab baru"
                            aria-label="Buka di tab baru"
                        >
                            <ExternalLink aria-hidden />
                        </a>
                    </Button>
                    <Button
                        asChild
                        variant="ghost"
                        className="size-9 bg-primary-soft p-0 font-bold text-primary-deep hover:text-primary-deep sm:w-auto sm:px-3"
                    >
                        <a
                            href={file.url}
                            download={file.name}
                            aria-label="Unduh lampiran"
                            title="Unduh lampiran"
                        >
                            <Download aria-hidden />{' '}
                            <span className="hidden sm:inline">Unduh</span>
                        </a>
                    </Button>
                    <DialogClose asChild>
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Tutup pratinjau"
                            title="Tutup pratinjau"
                        >
                            <X aria-hidden />
                        </Button>
                    </DialogClose>
                </header>
                <div
                    className="flex min-h-0 flex-1 flex-col bg-neutral-soft"
                    key={file.id}
                >
                    {failed || !canPreview ? (
                        <div className="m-auto px-6 text-center" role="alert">
                            <FileQuestion
                                aria-hidden
                                className="mx-auto mb-3 size-8 text-muted-foreground"
                            />
                            <p className="text-sm font-bold">
                                Pratinjau tidak tersedia
                            </p>
                            <p className="mt-1 text-[0.8438rem] text-muted-foreground">
                                Coba buka di tab baru atau unduh berkas aslinya.
                            </p>
                        </div>
                    ) : file.mime === 'application/pdf' ? (
                        <PdfPreview
                            url={file.url}
                            zoom={zoom}
                            onError={markFailed}
                        />
                    ) : (
                        <ImagePreview
                            file={file}
                            zoom={zoom}
                            onError={markFailed}
                        />
                    )}
                </div>
                <footer className="flex flex-wrap items-center justify-between gap-1 border-t border-border px-2 py-2 sm:px-4 sm:py-3">
                    {files.length > 1 && (
                        <div className="flex items-center gap-1">
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={index === 0}
                                aria-label="Lampiran sebelumnya"
                                onClick={() => move(-1)}
                            >
                                <ChevronLeft aria-hidden />
                            </Button>
                            <span
                                data-numeric
                                className="text-xs font-semibold"
                            >
                                <span className="hidden sm:inline">
                                    Lampiran{' '}
                                </span>
                                {index + 1} / {files.length}
                            </span>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={index === files.length - 1}
                                aria-label="Lampiran berikutnya"
                                onClick={() => move(1)}
                            >
                                <ChevronRight aria-hidden />
                            </Button>
                        </div>
                    )}
                    {!failed && canPreview && (
                        <div className="ml-auto flex items-center">
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={zoom === 50}
                                aria-label="Perkecil"
                                onClick={() => setZoom(zoom - 25)}
                            >
                                <ZoomOut aria-hidden />
                            </Button>
                            <button
                                type="button"
                                data-numeric
                                className="w-14 rounded-md py-2 text-xs font-bold hover:bg-neutral-soft"
                                title="Atur ulang ukuran"
                                aria-label="Atur ulang ukuran"
                                onClick={() => setZoom(100)}
                            >
                                {zoom}%
                            </button>
                            <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                disabled={zoom === 300}
                                aria-label="Perbesar"
                                onClick={() => setZoom(zoom + 25)}
                            >
                                <ZoomIn aria-hidden />
                            </Button>
                        </div>
                    )}
                </footer>
            </DialogContent>
        </Dialog>
    );
}

function ImagePreview({
    file,
    zoom,
    onError,
}: {
    file: NoteFile;
    zoom: number;
    onError: () => void;
}) {
    const [ready, setReady] = useState(false);
    const [pixel, setPixel] = useState(false);

    return (
        <div
            className="h-full overflow-auto overscroll-contain p-3 sm:p-5"
            tabIndex={0}
            aria-label="Pratinjau gambar"
        >
            {!ready && <Loading />}
            {pixel ? (
                <p className="grid h-full place-items-center text-sm text-muted-foreground">
                    Ukuran asli gambar hanya 1 × 1 piksel.
                </p>
            ) : (
                <div
                    className="flex min-h-full min-w-full"
                    style={{
                        width: Math.max(zoom, 100) + '%',
                        height: Math.max(zoom, 100) + '%',
                    }}
                >
                    <img
                        className="m-auto object-contain"
                        style={{
                            width: Math.min(zoom, 100) + '%',
                            height: Math.min(zoom, 100) + '%',
                        }}
                        src={file.url}
                        alt={file.name}
                        onLoad={({ currentTarget }) => {
                            setPixel(
                                currentTarget.naturalWidth === 1 &&
                                    currentTarget.naturalHeight === 1,
                            );
                            setReady(true);
                        }}
                        onError={onError}
                    />
                </div>
            )}
        </div>
    );
}
