import { Link } from '@inertiajs/react';
import {
    ArrowDown,
    ArrowUp,
    ArrowUpRight,
    CalendarClock,
    CheckCheck,
    CircleSlash,
    FileCheck2,
    FileSignature,
    FileText,
    GitBranch,
    Handshake,
    History,
    MessageSquareText,
    Paperclip,
    Plus,
    RotateCcw,
    Search,
    Send,
    Undo2,
    UserPlus,
    UserRoundCog,
} from 'lucide-react';
import { useState } from 'react';
import { FilterSelect } from '@/components/filter-select';
import { AttachmentList } from '@/components/leads/attachment-list';
import { AttachmentPreview } from '@/components/leads/attachment-preview';
import { NoteComposer } from '@/components/leads/note-composer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { longDate } from '@/data/leads';
import type {
    FollowUp,
    LeadDetail,
    LeadNote,
    NoteFile,
    StageStep,
} from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { show as contentShow } from '@/routes/content';
import { show as letterShow } from '@/routes/letters';

const kinds = {
    entry: ['Tahap', UserPlus],
    stage: ['Tahap', GitBranch],
    closed: ['Tahap', CircleSlash],
    reopened: ['Tahap', RotateCcw],
    owner: ['Tim', UserRoundCog],
    contract: ['Kontrak', FileSignature],
    scheduled: ['Follow-up', CalendarClock],
    revisit: ['Follow-up', CalendarClock],
    completed: ['Follow-up', CheckCheck],
    note: ['Catatan', MessageSquareText],
    attachment: ['Dokumen', Paperclip],
    draft: ['Dokumen', FileText],
    issued: ['Dokumen', Send],
    received: ['Dokumen', FileCheck2],
    sent: ['Serah terima', Send],
    handedOver: ['Serah terima', Handshake],
    withdrawn: ['Serah terima', Undo2],
} as const;

export type HistoryEvent = {
    id: string;
    kind: keyof typeof kinds;
    title: string;
    date: string | null;
    time: string | null;
    actor?: string | null;
    detail?: string | null;
    step?: number | null;
    noteId?: number;
    followUpId?: number;
    letterId?: number;
    file?: NoteFile;
};

type Props = {
    lead: LeadDetail;
    events: HistoryEvent[];
    steps: StageStep[];
    notes: LeadNote[];
    followUps: FollowUp[];
};

const PAGE_SIZE = 6;
const categoryOptions = [
    ...new Set(Object.values(kinds).map(([category]) => category)),
];

function HistoryRow({
    row,
    lead,
    showDate,
    onPreview,
}: {
    row: ReturnType<typeof historyRows>[number];
    lead: LeadDetail;
    showDate: boolean;
    onPreview: (file: NoteFile) => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const {
        event,
        icon: Icon,
        step,
        body,
        files,
        date,
        link,
        outcome,
        scheduled,
    } = row;
    const long = body && (body.length > 270 || body.split('\n').length > 5);
    const closed = lead.status !== 'aktif';

    return (
        <li className="group/event relative">
            {showDate && (
                <div className="relative flex items-center gap-3 bg-card py-2 text-xs font-extrabold text-secondary-foreground">
                    <time dateTime={event.date ?? undefined}>{date}</time>
                    <span className="h-px flex-1 bg-border" />
                </div>
            )}
            <div className="relative flex min-w-0 gap-3 py-2.5 before:absolute before:inset-y-0 before:left-4 before:w-px before:bg-border group-last/event:before:h-4">
                <span
                    aria-hidden
                    className={cn(
                        'relative grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-card',
                        row.categories.includes('Dokumen')
                            ? 'bg-info-soft text-info'
                            : step?.current ||
                                event.kind === 'completed' ||
                                event.kind === 'handedOver'
                              ? 'bg-primary-soft text-primary-deep'
                              : 'bg-neutral-soft text-secondary-foreground',
                    )}
                >
                    <Icon className="size-4" />
                </span>
                <div className="min-w-0 flex-1 pt-1 text-[0.8438rem] leading-relaxed wrap-anywhere">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                        <h3 className="font-extrabold">{event.title}</h3>
                        {event.time && (
                            <time
                                dateTime={
                                    event.date + 'T' + event.time + ':00+08:00'
                                }
                                className="text-xs text-muted-foreground"
                                data-numeric
                            >
                                {event.time}
                            </time>
                        )}
                    </div>
                    {event.actor && (
                        <p className="text-xs font-semibold text-muted-foreground">
                            {event.actor}
                        </p>
                    )}
                    {step && (
                        <p
                            className={cn(
                                'mt-0.5 text-xs text-muted-foreground',
                                step.current &&
                                    lead.stalled &&
                                    'font-bold text-destructive',
                            )}
                            data-numeric
                        >
                            {step.current &&
                                (closed
                                    ? 'Berhenti di sini'
                                    : lead.stalled
                                      ? 'Mandek'
                                      : 'Tahap sekarang')}
                            {step.current && ' · '}
                            {step.days} hari
                            {step.current &&
                                !closed &&
                                ' dari batas ' + lead.threshold + ' hari'}
                        </p>
                    )}
                    {scheduled && (
                        <p className="text-xs font-semibold text-muted-foreground">
                            {scheduled}
                        </p>
                    )}
                    {outcome && (
                        <p className="mt-1 font-bold text-primary-deep">
                            {outcome}
                        </p>
                    )}
                    {body && (
                        <p className="mt-0.5 whitespace-pre-wrap text-secondary-foreground">
                            {long && !expanded
                                ? body
                                      .split('\n')
                                      .slice(0, 5)
                                      .join('\n')
                                      .slice(0, 270) + '…'
                                : body}
                        </p>
                    )}
                    {long && (
                        <button
                            type="button"
                            className="py-1.5 text-xs font-bold text-primary-deep hover:underline"
                            aria-expanded={expanded}
                            onClick={() => setExpanded(!expanded)}
                        >
                            {expanded ? 'Ringkas' : 'Baca selengkapnya'}
                        </button>
                    )}
                    {files.length > 0 && (
                        <div className="mt-2">
                            <AttachmentList
                                files={files}
                                onPreview={onPreview}
                            />
                        </div>
                    )}
                    {link && (
                        <Link
                            href={link.href}
                            className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-primary-deep hover:underline"
                        >
                            {link.label}
                            <ArrowUpRight className="size-3.5" aria-hidden />
                        </Link>
                    )}
                </div>
            </div>
        </li>
    );
}

/** Resolve the references once, including files that belong to a note and to the document filter. */
function historyRows({ events, steps, notes, followUps, lead }: Props) {
    const byNote = new Map(notes.map((item) => [item.id, item]));
    const byFollowUp = new Map(followUps.map((item) => [item.id, item]));

    return events.map((event) => {
        const note = event.noteId ? byNote.get(event.noteId) : undefined;
        const task = event.followUpId
            ? byFollowUp.get(event.followUpId)
            : undefined;
        const step = event.step == null ? undefined : steps[event.step];
        const files = note?.files ?? (event.file ? [event.file] : []);
        const [category, icon] = kinds[event.kind];
        const categories: string[] = [category];

        if (files.length && category !== 'Dokumen') {
            categories.push('Dokumen');
        }

        const completed = event.kind === 'completed';
        const outcome = completed ? task?.outcome : null;
        const body =
            note?.body ||
            (completed ? task?.resultNote || task?.note : task?.note) ||
            event.detail;
        let scheduled = null;

        if (task && !completed) {
            scheduled = 'Untuk ' + longDate(task.at);

            if (!task.done && lead.status !== 'aktif') {
                scheduled += ' · Batal karena lead ditutup';
            }
        } else if (task && !event.date) {
            scheduled = 'Jadwal awal ' + longDate(task.at);
        }

        const date = event.date
            ? longDate(event.date)
            : 'Tanggal tidak tercatat';
        const link = event.letterId
            ? { href: letterShow(event.letterId), label: 'Buka surat' }
            : event.kind === 'entry' && lead.contentId
              ? { href: contentShow(lead.contentId), label: 'Buka konten' }
              : null;
        const search = [
            event.title,
            event.actor,
            body,
            outcome,
            date,
            scheduled,
            ...categories,
            ...files.map((file) => file.name),
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

        return {
            event,
            step,
            files,
            categories,
            icon,
            body,
            scheduled,
            outcome,
            date,
            link,
            search,
        };
    });
}

export function LeadHistory(props: Props) {
    const can = usePermissions();
    const [category, setCategory] = useState('all');
    const [query, setQuery] = useState('');
    const [oldest, setOldest] = useState(false);
    const [limit, setLimit] = useState(PAGE_SIZE);
    const [composing, setComposing] = useState(false);
    const [preview, setPreview] = useState<NoteFile>();
    const rows = historyRows(props);
    const gallery = rows
        .flatMap((row) => row.files)
        .filter((file) => file.available);
    const options = categoryOptions.filter((value) =>
        rows.some((row) => row.categories.includes(value)),
    );
    const term = query.trim().toLowerCase();
    const filtered = rows.filter(
        (row) =>
            (category === 'all' || row.categories.includes(category)) &&
            row.search.includes(term),
    );
    // Undated legacy records stay together at the end in both directions.
    const ordered = oldest
        ? [
              ...filtered.filter((row) => row.event.date).reverse(),
              ...filtered.filter((row) => !row.event.date),
          ]
        : filtered;
    const visible = ordered.slice(0, limit);
    const remaining = filtered.length - visible.length;
    const reset = () => {
        setQuery('');
        setCategory('all');
        setLimit(PAGE_SIZE);
        setOldest(false);
    };

    return (
        <section
            aria-labelledby="history-heading"
            className="@container min-w-0 rounded-xl border border-border bg-card p-4 shadow-lift sm:p-5"
        >
            <header className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id="history-heading"
                    className="flex items-center gap-2 text-base font-extrabold tracking-[-0.02em]"
                >
                    <History className="size-5 text-primary" aria-hidden />
                    Riwayat
                </h2>
                <div className="flex flex-wrap gap-2">
                    {gallery.length > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setPreview(gallery[0])}
                            className="px-2 text-xs"
                        >
                            <Paperclip aria-hidden />
                            {gallery.length} lampiran
                        </Button>
                    )}
                    {can('leads') && (
                        <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            className="bg-primary-soft text-xs font-bold text-primary-deep"
                            aria-expanded={composing}
                            onClick={() => setComposing(!composing)}
                        >
                            {composing ? (
                                'Tutup catatan'
                            ) : (
                                <>
                                    <Plus aria-hidden /> Tambah catatan
                                </>
                            )}
                        </Button>
                    )}
                </div>
            </header>

            {can('leads') && (
                <div hidden={!composing} className="mt-3">
                    <NoteComposer
                        leadId={props.lead.id}
                        onSaved={() => {
                            reset();
                            setComposing(false);
                        }}
                    />
                </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
                <div className="relative min-w-0 grow basis-full @min-[30rem]:basis-36">
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    />
                    <Input
                        type="search"
                        aria-label="Cari di riwayat"
                        placeholder="Cari di riwayat"
                        className="h-9 pl-9"
                        value={query}
                        onChange={(e) => {
                            setQuery(e.target.value);
                            setLimit(PAGE_SIZE);
                        }}
                    />
                </div>
                <FilterSelect
                    label="Jenis aktivitas"
                    value={category}
                    className="h-9 w-auto flex-1 py-2 @min-[30rem]:flex-none"
                    onChange={(value) => {
                        setCategory(value);
                        setLimit(PAGE_SIZE);
                    }}
                    options={[
                        { value: 'all', label: 'Semua aktivitas' },
                        ...options.map((value) => ({ value, label: value })),
                    ]}
                />
                <Button
                    type="button"
                    variant="outline"
                    className="px-2.5 text-xs font-bold"
                    aria-label={
                        oldest
                            ? 'Tampilkan yang terbaru dulu'
                            : 'Tampilkan yang terlama dulu'
                    }
                    onClick={() => {
                        setOldest(!oldest);
                        setLimit(PAGE_SIZE);
                    }}
                >
                    {oldest ? (
                        <ArrowUp aria-hidden />
                    ) : (
                        <ArrowDown aria-hidden />
                    )}
                    {oldest ? 'Terlama' : 'Terbaru'}
                </Button>
            </div>
            <div className="mt-3 flex justify-between gap-2 text-xs text-muted-foreground">
                <span role="status" data-numeric>
                    {remaining > 0 && `${visible.length} dari `}
                    {filtered.length} aktivitas
                </span>
                {term || category !== 'all' ? (
                    <button
                        type="button"
                        onClick={reset}
                        className="font-bold text-primary-deep hover:underline"
                    >
                        Hapus filter
                    </button>
                ) : (
                    <span>Waktu WITA</span>
                )}
            </div>
            {visible.length === 0 && (
                <p className="py-7 text-center text-sm text-muted-foreground">
                    Tidak ada aktivitas yang cocok. Coba kata kunci atau jenis
                    lain.
                </p>
            )}
            <ol aria-label="Urutan aktivitas" className="mt-3">
                {visible.map((row, index) => (
                    <HistoryRow
                        key={row.event.id}
                        row={row}
                        lead={props.lead}
                        onPreview={setPreview}
                        showDate={
                            index === 0 || visible[index - 1].date !== row.date
                        }
                    />
                ))}
            </ol>
            {(remaining > 0 || limit > PAGE_SIZE) && (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-border pt-2">
                    {remaining > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-xs font-bold text-primary-deep"
                            onClick={() => setLimit(limit + PAGE_SIZE)}
                        >
                            Tampilkan {Math.min(PAGE_SIZE, remaining)} lagi
                        </Button>
                    )}
                    {limit > PAGE_SIZE && (
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="text-xs"
                            onClick={() => setLimit(PAGE_SIZE)}
                        >
                            Lebih sedikit
                        </Button>
                    )}
                </div>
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
