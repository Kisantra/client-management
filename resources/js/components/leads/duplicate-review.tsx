import { ArrowUpRight, Files, RefreshCw } from 'lucide-react';
import type {
    DuplicateCheck,
    useLeadDuplicates,
} from '@/components/leads/use-lead-duplicates';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { show } from '@/routes/leads';

const labels = {
    company: 'nama client',
    phone: 'telepon',
    email: 'email',
    npwp: 'NPWP',
};
const list = new Intl.ListFormat('id-ID');

function Matches({ result }: { result: DuplicateCheck }) {
    return (
        <>
            <ul className="divide-y divide-border">
                {result.matches.map((match) => (
                    <li key={match.id}>
                        <a
                            href={show(match.id).url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-center gap-3 rounded-sm py-3 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                            <span className="min-w-0 flex-1 text-sm [overflow-wrap:anywhere]">
                                <span className="block font-extrabold text-primary-deep group-hover:underline">
                                    {match.company}
                                </span>
                                <span className="mt-0.5 block text-xs font-medium text-secondary-foreground">
                                    {match.archived
                                        ? 'Arsip lead'
                                        : match.stage}
                                    {' · '}
                                    {match.owner || 'Belum ditugaskan'}
                                </span>
                                <span className="mt-1 block text-xs font-semibold">
                                    Cocok pada{' '}
                                    {list.format(
                                        match.fields.map(
                                            (field) => labels[field],
                                        ),
                                    )}
                                </span>
                            </span>
                            <span className="sr-only">
                                Buka detail di tab baru
                            </span>
                            <ArrowUpRight
                                aria-hidden
                                className="size-4 shrink-0 text-primary-deep"
                            />
                        </a>
                    </li>
                ))}
            </ul>
            {result.total > result.matches.length && (
                <p className="text-xs text-secondary-foreground">
                    Menampilkan {result.matches.length} dari {result.total}{' '}
                    kecocokan terdekat.
                </p>
            )}
        </>
    );
}

export function DuplicateNotice({
    result,
    failed,
    retry,
}: ReturnType<typeof useLeadDuplicates>) {
    if (failed) {
        return (
            <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-neutral-soft px-3 py-2 text-sm sm:col-span-2"
            >
                <p>Pencarian gagal. Data akan diperiksa lagi saat disimpan.</p>
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={retry}
                >
                    <RefreshCw aria-hidden /> Coba lagi
                </Button>
            </div>
        );
    }

    if (!result) {
        return null;
    }

    return (
        <aside
            aria-label="Kemungkinan duplikat"
            className="min-w-0 rounded-lg bg-info-soft px-4 pt-3 pb-1 sm:col-span-2"
        >
            <h3
                role="status"
                className="flex items-center gap-2 text-sm font-bold text-info"
            >
                <Files aria-hidden className="size-4 shrink-0" />
                {result.total} kemungkinan duplikat
            </h3>
            <Matches result={result} />
        </aside>
    );
}

export function DuplicateReview({
    result,
    editing,
    onCancel,
    onConfirm,
}: {
    result: DuplicateCheck;
    editing: boolean;
    onCancel: () => void;
    onConfirm: (confirmation: string) => void;
}) {
    return (
        <Dialog open onOpenChange={(open) => !open && onCancel()}>
            <DialogContent className="grid-cols-[minmax(0,1fr)] gap-3">
                <DialogHeader>
                    <DialogTitle className="pr-6 leading-snug">
                        Periksa kemungkinan duplikat
                    </DialogTitle>
                    <DialogDescription>
                        Buka data yang cocok di tab baru untuk membandingkan
                        tanpa kehilangan isian formulir.
                    </DialogDescription>
                </DialogHeader>
                <div className="border-y border-border">
                    <Matches result={result} />
                </div>
                <p className="text-sm text-secondary-foreground">
                    {editing
                        ? 'Jika dilanjutkan, hanya data yang sedang kamu edit yang berubah.'
                        : 'Lanjutkan hanya jika kamu ingin membuat data terpisah.'}
                </p>
                <DialogFooter>
                    <Button type="button" variant="outline" onClick={onCancel}>
                        Kembali ke formulir
                    </Button>
                    <Button
                        type="button"
                        onClick={() =>
                            result.confirmation &&
                            onConfirm(result.confirmation)
                        }
                    >
                        {editing ? 'Tetap simpan perubahan' : 'Simpan terpisah'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
