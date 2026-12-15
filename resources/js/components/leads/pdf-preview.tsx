import { ChevronLeft, ChevronRight, LoaderCircle } from 'lucide-react';
import type {
    PDFDocumentProxy,
    PDFDocumentLoadingTask,
    RenderTask,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type Props = {
    url: string;
    zoom: number;
    onError: () => void;
};

/** Load only the open file and draw only the requested page, including on phones. */
export function PdfPreview({ url, zoom, onError }: Props) {
    const [pdf, setPdf] = useState<PDFDocumentProxy>();
    const [page, setPage] = useState(1);
    const [width, setWidth] = useState(0);
    const scroller = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const controller = new AbortController();
        let task: PDFDocumentLoadingTask | undefined;
        async function load() {
            const [pdfjs, response] = await Promise.all([
                import('pdfjs-dist'),
                fetch(url, { signal: controller.signal }),
            ]);

            if (!response.ok) {
                throw new Error('PDF tidak tersedia');
            }

            const data = await response.arrayBuffer();

            if (controller.signal.aborted) {
                return;
            }

            pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
            task = pdfjs.getDocument({ data });
            const loaded = await task.promise;

            if (!controller.signal.aborted) {
                setPdf(loaded);
            }
        }
        load().catch(() => {
            if (!controller.signal.aborted) {
                onError();
            }
        });

        return () => {
            controller.abort();
            void task?.destroy();
        };
    }, [url, onError]);

    useEffect(() => {
        const observer = new ResizeObserver(([entry]) => {
            setWidth(Math.floor(Math.min(entry.contentRect.width, 800)));
        });
        observer.observe(scroller.current!);

        return () => observer.disconnect();
    }, []);

    const changePage = (step: number) => {
        scroller.current?.scrollTo(0, 0);
        setPage((current) => current + step);
    };

    return (
        <>
            {pdf && pdf.numPages > 1 && (
                <div className="flex shrink-0 items-center justify-center gap-2 border-b border-border bg-card py-1">
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Halaman sebelumnya"
                        disabled={page === 1}
                        onClick={() => changePage(-1)}
                    >
                        <ChevronLeft aria-hidden />
                    </Button>
                    <span
                        className="text-xs font-semibold"
                        aria-live="polite"
                        data-numeric
                    >
                        Halaman {page} dari {pdf.numPages}
                    </span>
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Halaman berikutnya"
                        disabled={page === pdf.numPages}
                        onClick={() => changePage(1)}
                    >
                        <ChevronRight aria-hidden />
                    </Button>
                </div>
            )}
            <div
                ref={scroller}
                className="min-h-0 flex-1 overflow-auto overscroll-contain p-3 sm:p-5"
                tabIndex={0}
                aria-label="Halaman PDF"
            >
                {pdf && width > 0 ? (
                    <PageCanvas
                        key={page}
                        pdf={pdf}
                        page={page}
                        width={Math.round((width * zoom) / 100)}
                        onError={onError}
                    />
                ) : (
                    <Loading />
                )}
            </div>
        </>
    );
}

export function Loading() {
    return (
        <div
            role="status"
            className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground"
        >
            <LoaderCircle
                className="size-4 animate-spin motion-reduce:animate-none"
                aria-hidden
            />
            Memuat pratinjau…
        </div>
    );
}

function PageCanvas({
    pdf,
    page,
    width,
    onError,
}: {
    pdf: PDFDocumentProxy;
    page: number;
    width: number;
    onError: () => void;
}) {
    const ref = useRef<HTMLCanvasElement>(null);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let cancelled = false;
        let render: RenderTask | undefined;
        const canvas = ref.current!;
        async function draw() {
            const source = await pdf.getPage(page);

            if (cancelled) {
                return;
            }

            const size = source.getViewport({ scale: 1 });
            // Bound backing pixels independently of the zoomed CSS size.
            const scale = Math.min(
                (width * Math.min(window.devicePixelRatio, 2)) / size.width,
                Math.sqrt(8_000_000 / (size.width * size.height)),
                8192 / Math.max(size.width, size.height),
            );
            const viewport = source.getViewport({ scale });
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            render = source.render({ canvas, viewport });
            await render.promise;

            if (!cancelled) {
                setReady(true);
            }
        }
        draw().catch(() => {
            if (!cancelled) {
                onError();
            }
        });

        return () => {
            cancelled = true;
            render?.cancel();
        };
    }, [pdf, page, width, onError]);

    return (
        <>
            {!ready && <Loading />}
            <canvas
                ref={ref}
                role="img"
                aria-label={'Halaman ' + page + ' dari ' + pdf.numPages}
                hidden={!ready}
                style={{ width }}
                className="mx-auto h-auto max-w-none bg-white shadow-lift-lg"
            />
        </>
    );
}
