import { Link, router } from '@inertiajs/react';
import {
    ArrowUpRight,
    CalendarDays,
    Check,
    ChevronRight,
    ClipboardList,
    FileText,
    MessageCircle,
    Pencil,
    Plus,
    Sun,
    UsersRound,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import { ChannelMarks } from '@/components/content/channel-marks';
import { TaskEditor } from '@/components/dashboard/task-editor';
import { FilterSelect } from '@/components/filter-select';
import { ListPager } from '@/components/list-pager';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { kinds, tabNames } from '@/data/agenda';
import type { Agenda, AgendaItem, AgendaTab, TaskKind } from '@/data/agenda';
import { entryDate } from '@/data/leads';
import { cn } from '@/lib/utils';
import { content, dashboard, tasks } from '@/routes';
import { show as contentShow } from '@/routes/content';
import { show as leadShow } from '@/routes/leads';
import { update as updateFollowUp } from '@/routes/leads/follow-ups';
import { update as updateTask } from '@/routes/tasks';

const icons = {
    task: ClipboardList,
    content: FileText,
    followup: MessageCircle,
};
const kindKeys = Object.keys(kinds) as TaskKind[];
const tabs = Object.keys(tabNames) as AgendaTab[];

const emptyMessage = {
    today: 'Belum ada jadwal hari ini.',
    upcoming: 'Belum ada tugas mendatang.',
    late: 'Tidak ada tugas yang terlambat.',
    done: 'Belum ada tugas yang selesai.',
};

type Selection = Partial<Pick<Agenda, 'scope' | 'tab' | 'kind' | 'page'>>;

function params(agenda: Agenda, change: Selection = {}) {
    const { tab, kind, scope } = { ...agenda, ...change };

    return {
        agenda: tab === 'today' ? undefined : tab,
        scope: scope === 'team' ? undefined : scope,
        kind: kind === 'all' ? undefined : kind,
        agendaPage: change.page,
    };
}

export function MyDay({
    agenda,
    full = false,
}: {
    agenda: Agenda;
    full?: boolean;
}) {
    const [edit, setEdit] = useState<AgendaItem | null | undefined>(undefined);
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const { tab, kind, scope, counts, items } = agenda;
    const count = counts[kind];
    const pendingKinds = kindKeys.filter(
        (key) => (kind === 'all' || key === kind) && counts[key].late > 0,
    );
    const go = (change: Selection) => {
        const url = full ? tasks.url() : dashboard.url();

        router.get(url, params(agenda, change), {
            preserveScroll: true,
            preserveState: true,
            replace: true,
            only: ['agenda'],
            onStart: () => {
                setFailed(false);
                setPending(true);
            },
            onFinish: () => setPending(false),
            onNetworkError: () => {
                setFailed(true);

                return false;
            },
        });
    };
    const add = () => setEdit(null);
    const showNewTask = (due: string, assignedToMe: boolean) => {
        const nextTab =
            due === agenda.today
                ? 'today'
                : due < agenda.today
                  ? 'late'
                  : 'upcoming';
        const nextKind = kind === 'all' ? 'all' : 'task';
        const nextScope = assignedToMe ? scope : 'team';

        if (
            nextTab !== tab ||
            nextKind !== kind ||
            nextScope !== scope ||
            agenda.page !== 1
        ) {
            go({ tab: nextTab, kind: nextKind, scope: nextScope });
        }
    };

    return (
        <section
            aria-label="My Day"
            className="@container flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card p-4 shadow-lift sm:p-5"
        >
            <header className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-lg font-extrabold tracking-[-0.02em]">
                    <Sun
                        className="size-5 text-primary"
                        strokeWidth={2}
                        aria-hidden
                    />
                    My Day
                </h2>
                <div className="flex items-center gap-1 rounded-md bg-neutral-soft p-1">
                    {(['team', 'mine'] as const).map((key) => {
                        const Icon = key === 'mine' ? UserRound : UsersRound;

                        return (
                            <button
                                type="button"
                                key={key}
                                aria-pressed={key === scope}
                                onClick={() => go({ scope: key })}
                                className={cn(
                                    'inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-xs font-bold transition-colors',
                                    key === scope
                                        ? 'bg-card text-primary-deep shadow-lift'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                <Icon
                                    className="hidden size-3.5 @min-[21rem]:block"
                                    aria-hidden
                                />
                                {key === 'mine' ? 'Tugas saya' : 'Tim'}
                            </button>
                        );
                    })}
                </div>
            </header>

            <div className="mt-3 flex items-center justify-between gap-1 overflow-x-auto border-b border-border @min-[32rem]:justify-start @min-[32rem]:gap-6">
                {tabs.map((key) => (
                    <button
                        type="button"
                        key={key}
                        onClick={() => go({ tab: key })}
                        aria-pressed={tab === key}
                        className={cn(
                            'inline-flex shrink-0 items-center gap-1.5 border-b-2 py-3 text-xs font-bold transition-colors @min-[25rem]:text-[0.8438rem]',
                            tab === key
                                ? 'border-primary text-primary-deep'
                                : 'border-transparent text-muted-foreground hover:text-foreground',
                        )}
                    >
                        {tabNames[key]}
                        {key === 'late' && count.late > 0 && (
                            <span
                                className="hidden rounded-full bg-destructive-soft px-1.5 py-0.5 text-[0.6875rem] text-destructive @min-[18rem]:inline"
                                data-numeric
                            >
                                {count.late}
                            </span>
                        )}
                    </button>
                ))}
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <FilterSelect
                    label="Jenis tugas"
                    value={kind}
                    onChange={(value) => go({ kind: value as Agenda['kind'] })}
                    className="w-auto bg-transparent px-2.5 py-1.5 text-xs shadow-none"
                    options={[
                        { value: 'all', label: 'Semua jenis' },
                        ...kindKeys.map((key) => ({
                            value: key,
                            label: kinds[key],
                        })),
                    ]}
                />
                <Button
                    size="sm"
                    variant={full ? 'default' : 'ghost'}
                    onClick={add}
                    className={cn(
                        'text-xs font-bold',
                        !full &&
                            'bg-primary-soft text-primary-deep hover:text-primary-deep',
                    )}
                >
                    <Plus aria-hidden />
                    Tambah tugas
                </Button>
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
                    'my-3 flex-1 transition-opacity',
                    pending && 'opacity-60',
                )}
            >
                {tab === 'today' && count.today > 0 && (
                    <div className="mb-1 pt-1">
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
                                edit={() => setEdit(item)}
                                tab={tab}
                            />
                        ))}
                    </ul>
                ) : (
                    <div className="py-4">
                        <div className="rounded-lg bg-primary-soft px-4 py-5">
                            <p className="text-sm font-bold text-primary-deep">
                                {emptyMessage[tab]}
                            </p>
                            <p className="mt-1 text-[0.8438rem] leading-relaxed text-secondary-foreground">
                                {tab === 'today' && pendingKinds.length > 0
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
                                                                : key ===
                                                                    'followup'
                                                                  ? 'Follow-up lead'
                                                                  : 'Tugas belum selesai'}
                                                        </span>
                                                        <span className="mt-0.5 block text-xs text-muted-foreground">
                                                            {key === 'content'
                                                                ? 'Tinjau draft dan jadwal tayang'
                                                                : key ===
                                                                    'followup'
                                                                  ? 'Lihat jadwal dan catatan follow-up'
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
                    <div className="mt-2 flex items-center justify-between gap-3">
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
            </div>
            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4 text-[0.8438rem] font-bold text-primary-deep">
                <Link
                    href={content()}
                    className="inline-flex items-center gap-2 hover:underline"
                >
                    <CalendarDays className="size-4" aria-hidden />
                    Buka kalender
                </Link>
                <Link
                    href={full ? dashboard() : tasks({ query: params(agenda) })}
                    className="inline-flex items-center gap-1 hover:underline"
                >
                    {full ? 'Ke dashboard' : 'Lihat semua tugas'}
                    <ArrowUpRight className="size-4" aria-hidden />
                </Link>
            </footer>
            {edit !== undefined && (
                <TaskEditor
                    item={edit}
                    agenda={agenda}
                    onCreated={showNewTask}
                    onClose={() => setEdit(undefined)}
                />
            )}
        </section>
    );
}

function AgendaRow({
    item,
    tab,
    edit,
}: {
    item: AgendaItem;
    tab: AgendaTab;
    edit: () => void;
}) {
    const [saving, setSaving] = useState(false);
    const Icon = icons[item.kind];
    const late = tab === 'late';
    const href =
        item.kind === 'content'
            ? contentShow(item.id)
            : item.leadId
              ? leadShow(item.leadId)
              : null;
    const toggle = () => {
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
    const text = (
        <>
            <span
                className={cn(
                    'line-clamp-2 text-[0.8438rem] font-bold wrap-anywhere',
                    item.done && 'text-muted-foreground line-through',
                )}
            >
                {label}
            </span>
            <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                {item.kind === 'content' ? (
                    <ChannelMarks channels={item.channels} max={2} />
                ) : (
                    (item.editable || item.kind === 'followup') && (
                        <Icon className="size-3.5" aria-hidden />
                    )
                )}
                {item.detail || kinds[item.kind]} ·{' '}
                {item.owner || 'Belum ditugaskan'}
            </span>
            {item.note && (
                <span className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {item.note}
                </span>
            )}
        </>
    );

    return (
        <li className="flex items-center gap-2.5 py-3">
            {item.editable || item.kind === 'followup' ? (
                <Checkbox
                    checked={item.done}
                    disabled={saving}
                    onCheckedChange={toggle}
                    aria-label={`${item.done ? 'Buka lagi' : 'Selesaikan'} ${label}`}
                    className="size-5 rounded-full border-muted-foreground"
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
