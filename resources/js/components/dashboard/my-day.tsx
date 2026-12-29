import { Link, router } from '@inertiajs/react';
import {
    ArrowUpRight,
    CalendarDays,
    Check,
    ChevronRight,
    ClipboardList,
    ListChecks,
    ListRestart,
    FileText,
    MessageCircle,
    Pencil,
    Plus,
    UsersRound,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { ChannelMarks } from '@/components/content/channel-marks';
import { WidgetHeading } from '@/components/dashboard/panel';
import { FilterSelect } from '@/components/filter-select';
import { FollowUpResultDialog } from '@/components/leads/followup-result-dialog';
import { RecoveryAction } from '@/components/leads/recovery-form';
import { ListPager } from '@/components/list-pager';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { kinds, tabNames } from '@/data/agenda';
import type { Agenda, AgendaItem, AgendaTab, TaskKind } from '@/data/agenda';
import { entryDate } from '@/data/leads';
import { agendaParams } from '@/hooks/use-agenda';
import type { AgendaChange } from '@/hooks/use-agenda';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { content, tasks } from '@/routes';
import { show as contentShow } from '@/routes/content';
import { show as leadShow } from '@/routes/leads';
import { update as updateFollowUp } from '@/routes/leads/follow-ups';
import { update as updateTask } from '@/routes/tasks';

const icons = {
    task: ClipboardList,
    content: FileText,
    followup: MessageCircle,
    recovery: ListRestart,
};
const kindKeys = Object.keys(kinds) as TaskKind[];
const tabs = Object.keys(tabNames) as AgendaTab[];

const emptyMessage = {
    today: 'Belum ada jadwal hari ini.',
    upcoming: 'Belum ada tugas mendatang.',
    late: 'Tidak ada tugas yang terlambat.',
    done: 'Belum ada tugas yang selesai.',
};

export function MyDay({
    agenda,
    go,
    pending,
    failed,
    onEdit,
}: AgendaControl & {
    pending: boolean;
    failed: boolean;
    onEdit: (item: AgendaItem | null) => void;
}) {
    const can = usePermissions();

    return (
        <section
            aria-label="Agenda kerja"
            className="@container min-w-0 overflow-hidden rounded-xl border border-border bg-card p-4 pb-0 shadow-lift"
        >
            <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                <WidgetHeading icon={ListChecks}>Agenda kerja</WidgetHeading>
                <AgendaScope
                    scope={agenda.scope}
                    go={go}
                    order={['mine', 'team']}
                    compact
                />
            </header>
            <div className="mt-2 flex flex-col @min-[27rem]:flex-row @min-[27rem]:items-center @min-[27rem]:gap-2 @min-[27rem]:border-b @min-[27rem]:border-border">
                <AgendaTabs agenda={agenda} go={go} compact />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 @min-[27rem]:mt-0">
                    <KindFilter kind={agenda.kind} go={go} compact />
                    {can('tasks') && (
                        <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onEdit(null)}
                            className="bg-primary-soft text-xs font-bold text-primary-deep hover:text-primary-deep @min-[29rem]/dashboard:hidden"
                        >
                            <Plus aria-hidden />
                            Tambah tugas
                        </Button>
                    )}
                </div>
            </div>
            {failed && (
                <p role="alert" className="mt-3 text-sm text-destructive">
                    Agenda belum diperbarui. Coba pilih filter lagi.
                </p>
            )}
            <div
                aria-live="polite"
                aria-busy={pending}
                className={cn(
                    'transition-opacity',
                    pending && 'pointer-events-none opacity-60',
                )}
            >
                <AgendaList agenda={agenda} go={go} onEdit={onEdit} compact />
            </div>
            <footer className="-mx-4 flex flex-wrap items-center justify-between gap-x-2 border-t border-border bg-neutral-soft/55 px-4 py-2 text-xs font-bold text-primary-deep @min-[22rem]:text-[0.8438rem]">
                {can('content', 'view') && (
                    <Link
                        href={content()}
                        className="inline-flex min-h-8 items-center gap-1.5 hover:underline"
                    >
                        <CalendarDays className="size-4" aria-hidden />
                        Buka kalender
                    </Link>
                )}
                <Link
                    href={tasks({
                        query: { view: 'daftar', ...agendaParams(agenda) },
                    })}
                    className="ml-auto inline-flex min-h-8 items-center gap-1 hover:underline"
                >
                    Lihat semua tugas
                    <ArrowUpRight className="size-4" aria-hidden />
                </Link>
            </footer>
        </section>
    );
}

type AgendaControl = { agenda: Agenda; go: AgendaChange };

export function AgendaScope({
    scope,
    go,
    order = ['team', 'mine'],
    compact = false,
}: {
    scope: Agenda['scope'];
    go: AgendaChange;
    order?: Agenda['scope'][];
    compact?: boolean;
}) {
    return (
        <div className="flex items-center gap-1 rounded-md bg-neutral-soft p-1">
            {order.map((key) => {
                const Icon = key === 'mine' ? UserRound : UsersRound;

                return (
                    <button
                        type="button"
                        key={key}
                        aria-pressed={key === scope}
                        onClick={() => go({ scope: key })}
                        className={cn(
                            'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-bold transition-colors',
                            compact && 'px-2 @min-[23rem]:px-2.5',
                            key === scope
                                ? compact
                                    ? 'bg-primary text-primary-foreground shadow-lift'
                                    : 'bg-card text-primary-deep shadow-lift'
                                : 'text-muted-foreground hover:text-foreground',
                        )}
                    >
                        <Icon
                            className={cn(
                                'hidden size-3.5',
                                compact
                                    ? '@min-[23rem]:block'
                                    : '@min-[21rem]:block',
                            )}
                            aria-hidden
                        />
                        {key === 'mine' ? 'Tugas saya' : 'Tim'}
                    </button>
                );
            })}
        </div>
    );
}

export function KindFilter({
    kind,
    go,
    compact = false,
}: {
    kind: Agenda['kind'];
    go: AgendaChange;
    compact?: boolean;
}) {
    const can = usePermissions();

    return (
        <FilterSelect
            label="Jenis tugas"
            value={kind}
            onChange={(value) => go({ kind: value as Agenda['kind'] })}
            className={
                compact
                    ? 'w-auto gap-1.5 bg-transparent px-2 py-1.5 text-xs shadow-none'
                    : 'h-10 min-w-0 gap-1 px-2.5 text-xs @min-[30rem]:text-[0.8438rem]'
            }
            options={[
                { value: 'all', label: 'Semua jenis' },
                ...kindKeys
                    .filter(
                        (key) =>
                            key === 'task' ||
                            can(
                                key === 'content' ? 'content' : 'leads',
                                'view',
                            ),
                    )
                    .map((key) => ({
                        value: key,
                        label: kinds[key],
                    })),
            ]}
        />
    );
}

export function AgendaTabs({
    agenda,
    go,
    compact = false,
}: AgendaControl & { compact?: boolean }) {
    const { tab, kind, counts } = agenda;
    const count = counts[kind];

    return (
        <div
            className={cn(
                'grid grid-cols-2 items-center gap-x-1 border-b border-border @min-[19rem]:flex @min-[19rem]:justify-between',
                compact
                    ? 'min-w-0 flex-1 @min-[18rem]:flex @min-[18rem]:justify-between @min-[27rem]:border-0 @min-[31rem]:mr-3 @min-[36rem]:justify-start @min-[36rem]:gap-5'
                    : 'mt-3 @min-[32rem]:justify-start @min-[32rem]:gap-6',
            )}
        >
            {tabs.map((key) => (
                <button
                    type="button"
                    key={key}
                    onClick={() => go({ tab: key })}
                    aria-pressed={tab === key}
                    className={cn(
                        'inline-flex items-center justify-center gap-1 border-b-2 py-3 text-xs font-bold transition-colors',
                        compact
                            ? '@min-[30rem]:gap-1.5 @min-[30rem]:text-[0.8438rem]'
                            : '@min-[25rem]:gap-1.5 @min-[25rem]:text-[0.8438rem]',
                        tab === key
                            ? 'border-primary text-primary-deep'
                            : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                >
                    {tabNames[key]}
                    {key === 'late' && count.late > 0 && (
                        <span
                            className="rounded-full bg-destructive-soft px-1.5 py-0.5 text-[0.6875rem] text-destructive"
                            data-numeric
                        >
                            {count.late}
                        </span>
                    )}
                </button>
            ))}
        </div>
    );
}

export function AgendaList({
    agenda,
    go,
    onEdit,
    compact = false,
}: AgendaControl & { onEdit: (item: AgendaItem) => void; compact?: boolean }) {
    const { tab, kind, scope, counts, items } = agenda;
    const count = counts[kind];
    const pendingKinds = kindKeys.filter(
        (key) => (kind === 'all' || key === kind) && counts[key].late > 0,
    );

    return (
        <>
            {/* The priority strip already carries today's unfiltered progress. */}
            {tab === 'today' &&
                kind !== 'recovery' &&
                count.today > 0 &&
                (!compact || kind !== 'all') && (
                    <div className={cn('mb-1 pt-1', compact && 'mt-2')}>
                        <div
                            className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground"
                            data-numeric
                        >
                            <span>
                                {count.finished} dari {count.today} selesai
                            </span>
                            <span className="font-semibold text-primary-deep">
                                {count.finished === count.today
                                    ? 'Semua selesai'
                                    : `${count.today - count.finished} tersisa`}
                            </span>
                        </div>
                        <div
                            role="progressbar"
                            aria-label="Tugas hari ini"
                            aria-valuenow={count.finished}
                            aria-valuemin={0}
                            aria-valuemax={count.today}
                            className="h-1.5 overflow-hidden rounded-full bg-neutral-soft"
                        >
                            <div
                                className="h-full rounded-full bg-primary transition-[width]"
                                style={{
                                    width: `${(count.finished / count.today) * 100}%`,
                                }}
                            />
                        </div>
                    </div>
                )}
            {items.length > 0 ? (
                <ul className="divide-y divide-border">
                    {items.map((item) => (
                        <AgendaRow
                            key={`${item.kind}-${item.id}`}
                            item={item}
                            edit={() => onEdit(item)}
                            compact={compact}
                            tab={tab}
                            today={agenda.today}
                        />
                    ))}
                </ul>
            ) : (
                <div className="py-4">
                    <div className="rounded-lg bg-primary-soft px-4 py-5">
                        <p className="text-sm font-bold text-primary-deep">
                            {kind === 'recovery' && tab === 'done'
                                ? 'Pengingat yang ditangani keluar dari agenda.'
                                : emptyMessage[tab]}
                        </p>
                        <p className="mt-1 text-[0.8438rem] leading-relaxed text-secondary-foreground">
                            {kind === 'recovery' && tab === 'done'
                                ? 'Lihat riwayat kontak di detail lead.'
                                : tab === 'today' && pendingKinds.length > 0
                                  ? 'Mulai dari pekerjaan yang tertunda atau tambahkan tugas baru.'
                                  : kind !== 'all'
                                    ? 'Pilih semua jenis untuk melihat pekerjaan lainnya.'
                                    : scope === 'mine'
                                      ? 'Pilih Tim untuk melihat agenda bersama.'
                                      : 'Jadwal konten dan follow-up otomatis masuk ke agenda.'}
                        </p>
                    </div>
                    {tab === 'today' && pendingKinds.length > 0 && (
                        <div className="mt-5">
                            <h3 className="mb-1 text-sm font-bold">
                                Masih tertunda
                            </h3>
                            <ul className="divide-y divide-border">
                                {pendingKinds.map((key) => {
                                    const Icon = icons[key];

                                    return (
                                        <li key={key}>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    go({
                                                        kind: key,
                                                        tab: 'late',
                                                    })
                                                }
                                                className="group flex w-full items-center gap-3 rounded-md py-3 text-left transition-colors hover:bg-neutral-soft"
                                            >
                                                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-neutral-soft text-secondary-foreground group-hover:bg-primary-soft group-hover:text-primary-deep">
                                                    <Icon
                                                        className="size-4"
                                                        aria-hidden
                                                    />
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block text-[0.8438rem] font-bold">
                                                        {key === 'content'
                                                            ? 'Konten belum tayang'
                                                            : key === 'followup'
                                                              ? 'Follow-up lead'
                                                              : key ===
                                                                  'recovery'
                                                                ? 'Recovery lead'
                                                                : 'Tugas belum selesai'}
                                                    </span>
                                                    <span className="mt-0.5 block text-xs text-muted-foreground">
                                                        {key === 'content'
                                                            ? 'Tinjau draft dan jadwal tayang'
                                                            : key === 'followup'
                                                              ? 'Lihat jadwal dan catatan follow-up'
                                                              : key ===
                                                                  'recovery'
                                                                ? 'Lihat jadwal hubungi kembali'
                                                                : 'Periksa tenggat sebelumnya'}
                                                    </span>
                                                </span>
                                                <span
                                                    className="text-base font-bold"
                                                    data-numeric
                                                >
                                                    {counts[key].late}
                                                </span>
                                                <ChevronRight
                                                    className="size-4 text-muted-foreground"
                                                    aria-hidden
                                                />
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    )}
                </div>
            )}
            {agenda.last > 1 && (
                <div
                    className={cn(
                        'mt-2 flex items-center justify-between gap-3',
                        compact && 'mb-2',
                    )}
                >
                    <span
                        className="text-xs text-muted-foreground"
                        data-numeric
                    >
                        {count[tab]} tugas
                    </span>
                    <ListPager
                        current={agenda.page}
                        last={agenda.last}
                        onPage={(page) => go({ page })}
                    />
                </div>
            )}
        </>
    );
}

function AgendaRow({
    item,
    tab,
    today,
    edit,
    compact,
}: {
    compact: boolean;
    item: AgendaItem;
    tab: AgendaTab;
    today: string;
    edit: () => void;
}) {
    const [saving, setSaving] = useState(false);
    const [recording, setRecording] = useState(false);
    const Icon = icons[item.kind];
    const can = usePermissions();
    const late = tab === 'late';
    const href =
        item.kind === 'content'
            ? contentShow(item.id)
            : item.leadId
              ? leadShow(item.leadId)
              : null;
    const toggle = () => {
        if (item.leadId && !item.done) {
            setRecording(true);

            return;
        }

        const url = item.leadId
            ? updateFollowUp.url([item.leadId, item.id])
            : updateTask.url(item.id);
        router.patch(
            url,
            { done: !item.done },
            {
                preserveScroll: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
            },
        );
    };
    const label =
        item.kind === 'followup' ? `Hubungi ${item.title}` : item.title;
    const note = item.note && (
        <span
            className={cn(
                'mt-0.5 line-clamp-1 text-xs text-muted-foreground',
                compact && 'mt-1 text-secondary-foreground',
            )}
            title={item.note}
        >
            {item.note}
        </span>
    );
    const text = (
        <>
            <span
                className={cn(
                    'line-clamp-2 text-[0.8438rem] font-bold wrap-anywhere',
                    compact && 'text-sm font-extrabold tracking-[-0.01em]',
                    item.done && 'text-muted-foreground line-through',
                )}
            >
                {label}
            </span>
            {compact && note}
            <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs wrap-anywhere text-muted-foreground">
                {item.kind === 'content' ? (
                    <ChannelMarks channels={item.channels} max={2} />
                ) : (
                    (item.editable ||
                        (item.kind === 'followup' &&
                            item.destinations.length > 0)) && (
                        <Icon className="size-3.5" aria-hidden />
                    )
                )}
                {item.detail || kinds[item.kind]}
                {item.outcome && ' · ' + item.outcome}
                {!compact &&
                    item.inProgress &&
                    item.kind !== 'content' &&
                    ' · Dikerjakan'}
                {compact ? (
                    <span aria-hidden className="mx-0.5 h-3 w-px bg-input" />
                ) : (
                    ' · '
                )}
                {item.owner || 'Belum ditugaskan'}
                {compact && item.inProgress && item.kind !== 'content' && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-info-soft px-2 py-0.5 text-[0.6875rem] font-bold text-info">
                        <span
                            aria-hidden
                            className="size-1.5 rounded-full bg-info"
                        />
                        Dikerjakan
                    </span>
                )}
            </span>
            {!compact && note}
        </>
    );

    return (
        <li
            className={cn(
                'flex items-center gap-2.5 py-3',
                compact &&
                    'relative gap-3 py-3.5 transition-colors after:absolute after:top-[calc(50%+1rem)] after:bottom-[calc(-50%+1rem)] after:left-2.5 after:border-l after:border-dashed after:border-input last:after:hidden hover:bg-neutral-soft/60',
            )}
        >
            {recording && item.leadId && (
                <FollowUpResultDialog
                    leadId={item.leadId}
                    id={item.id}
                    company={item.title}
                    via={item.detail ?? ''}
                    at={item.due}
                    onClose={() => setRecording(false)}
                />
            )}
            {item.editable ||
            (item.kind === 'followup' && item.destinations.length > 0) ? (
                <Checkbox
                    checked={item.done}
                    disabled={saving}
                    onCheckedChange={toggle}
                    aria-label={`${item.done ? 'Buka lagi' : 'Selesaikan'} ${label}`}
                    className={cn(
                        'size-5 rounded-full border-muted-foreground',
                        compact &&
                            'relative z-10 bg-card before:absolute before:-inset-1.5 before:rounded-full hover:border-primary',
                        compact &&
                            item.inProgress &&
                            'border-primary bg-primary-soft',
                    )}
                />
            ) : (
                <span
                    className={cn(
                        'grid size-5 shrink-0 place-items-center rounded-full',
                        item.done
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground',
                    )}
                >
                    {item.done ? (
                        <Check className="size-3.5" aria-label="Selesai" />
                    ) : (
                        <Icon className="size-4" aria-hidden />
                    )}
                </span>
            )}
            {href ? (
                <Link
                    className="min-w-0 flex-1 hover:text-primary-deep"
                    href={href}
                >
                    {text}
                </Link>
            ) : item.editable ? (
                <button
                    type="button"
                    className="min-w-0 flex-1 text-left hover:text-primary-deep"
                    onClick={edit}
                >
                    {text}
                </button>
            ) : (
                <span className="min-w-0 flex-1">{text}</span>
            )}
            <span
                className={cn(
                    'shrink-0 text-right text-xs font-semibold',
                    late ? 'text-destructive' : 'text-muted-foreground',
                )}
                data-numeric
            >
                {tab !== 'today' && (
                    <span className="block">{entryDate(item.due)}</span>
                )}
                {item.time && (
                    <span className="block">{item.time.replace(':', '.')}</span>
                )}
            </span>
            {item.editable ? (
                <button
                    type="button"
                    aria-label={`Edit ${label}`}
                    className="rounded-md p-1.5 text-muted-foreground hover:bg-neutral-soft hover:text-primary-deep"
                    onClick={edit}
                >
                    <Pencil className="size-3.5" aria-hidden />
                </button>
            ) : item.recovery && item.leadId && can('leads') ? (
                <RecoveryAction
                    compact
                    today={today}
                    row={{
                        ...item.recovery,
                        id: item.leadId,
                        name: item.title,
                    }}
                />
            ) : href ? (
                <Link
                    href={href}
                    aria-label={`Buka ${label}`}
                    className="rounded-md p-1 text-muted-foreground hover:text-primary-deep"
                >
                    <ChevronRight className="size-4" aria-hidden />
                </Link>
            ) : null}
        </li>
    );
}
