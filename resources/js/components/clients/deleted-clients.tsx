import { router } from '@inertiajs/react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { restore } from '@/routes/clients';

export type DeletedClient = { id: number; company: string; deleted: string };

export function DeletedClients({ clients }: { clients: DeletedClient[] }) {
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState<number | null>(null);
    const matches = clients.filter((row) =>
        row.company.toLowerCase().includes(query.trim().toLowerCase()),
    );

    const recover = (id: number) => {
        router.post(
            restore.url(id),
            {},
            {
                preserveScroll: true,
                onStart: () => setBusy(id),
                onFinish: () => setBusy(null),
                onSuccess: () => setQuery(''),
            },
        );
    };

    return (
        <Dialog onOpenChange={() => setQuery('')}>
            <DialogTrigger asChild>
                <Button
                    variant="outline"
                    size="lg"
                    className="shrink-0 bg-card"
                >
                    <Trash2 aria-hidden />
                    <span className="sr-only @min-[20rem]:not-sr-only">
                        Terhapus ({clients.length})
                    </span>
                </Button>
            </DialogTrigger>
            <DialogContent className="flex max-h-[85dvh] flex-col gap-4 bg-card sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Client terhapus</DialogTitle>
                    <DialogDescription>
                        Pulihkan client ke tahap terakhir beserta catatan,
                        lampiran, follow-up, dan draf suratnya.
                    </DialogDescription>
                </DialogHeader>
                {clients.length > 5 && (
                    <Input
                        type="search"
                        value={query}
                        onChange={(event) => setQuery(event.target.value)}
                        aria-label="Cari client terhapus"
                        placeholder="Cari nama client"
                    />
                )}
                <ul className="min-h-0 divide-y overflow-y-auto">
                    {matches.map((client) => (
                        <li
                            key={client.id}
                            className="flex items-center justify-between gap-3 py-3"
                        >
                            <div className="min-w-0">
                                <p className="text-sm font-bold break-words">
                                    {client.company}
                                </p>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Dihapus {client.deleted}
                                </p>
                            </div>
                            <Button
                                variant="outline"
                                disabled={busy !== null}
                                aria-label={`Pulihkan ${client.company}`}
                                onClick={() => recover(client.id)}
                            >
                                <RotateCcw aria-hidden />
                                {busy === client.id
                                    ? 'Memulihkan…'
                                    : 'Pulihkan'}
                            </Button>
                        </li>
                    ))}
                    {!matches.length && (
                        <li className="py-3 text-sm text-muted-foreground">
                            Nama client tidak ditemukan.
                        </li>
                    )}
                </ul>
            </DialogContent>
        </Dialog>
    );
}
