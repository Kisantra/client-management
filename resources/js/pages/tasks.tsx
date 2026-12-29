import { Head, Link } from '@inertiajs/react';
import {
    ArrowUpRight,
    CalendarDays,
    Columns3,
    List,
    Plus,
    Sun,
} from 'lucide-react';
import {
    AgendaList,
    AgendaScope,
    AgendaTabs,
    KindFilter,
} from '@/components/dashboard/my-day';
import { TaskEditor } from '@/components/dashboard/task-editor';
import { FilterSelect } from '@/components/filter-select';
import { TaskBoard } from '@/components/tasks/task-board';
import { Button } from '@/components/ui/button';
import type { Agenda, Deadline } from '@/data/agenda';
import { asDate } from '@/data/leads';
import { useAgenda } from '@/hooks/use-agenda';
import type { AgendaChange } from '@/hooks/use-agenda';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { content, dashboard, tasks } from '@/routes';

const deadlines = [
    { value: 'all', label: 'Semua tenggat' },
    { value: 'today', label: 'Hari ini' },
    { value: 'late', label: 'Terlambat' },
    { value: 'upcoming', label: 'Mendatang' },
];

function ViewSwitch({ board, go }: { board: boolean; go: AgendaChange }) {
    return (
        <div
            role="group"
            aria-label="Tampilan tugas"
            className="relative isolate grid grid-cols-2 rounded-md border border-border bg-card p-1 shadow-lift"
        >
            <span
                aria-hidden
                className="pointer-events-none absolute inset-1 -z-10"
            >
                <span
                    className={cn(
                        'block h-full w-1/2 rounded-sm bg-primary motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out',
                        !board && 'translate-x-full',
                    )}
                />
            </span>
            {(['papan', 'daftar'] as const).map((view) => {
                const active = board === (view === 'papan');
                const Icon = view === 'papan' ? Columns3 : List;

                return (
                    <button
                        key={view}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                            if (!active) {
                                go({ view });
                            }
                        }}
                        className={cn(
                            'inline-flex h-8 items-center justify-center gap-1.5 rounded-sm px-2 text-xs font-bold motion-safe:transition-colors @min-[28rem]:px-3 @min-[28rem]:text-[0.8438rem]',
                            active
                                ? 'text-primary-foreground'
                                : 'text-secondary-foreground hover:text-primary-deep',
                        )}
                    >
                        <Icon
                            className="hidden size-4 @min-[21rem]:block"
                            aria-hidden
                        />
                        {view === 'papan' ? 'Papan' : 'Daftar'}
                    </button>
                );
            })}
        </div>
    );
}

function TodayProgress({ agenda, go }: { agenda: Agenda; go: AgendaChange }) {
    const { today, finished } = agenda.counts[agenda.kind];
    const active = agenda.board?.due === 'today';
    const recovery = agenda.kind === 'recovery';
    const summary = !today
        ? 'Tidak ada jadwal'
        : recovery
          ? `${today} pengingat`
          : `${finished} dari ${today} selesai`;

    return (
        <button
            type="button"
            aria-pressed={active}
            onClick={() => go({ due: active ? 'all' : 'today' })}
            className="col-span-2 flex w-full items-center gap-2 rounded-sm text-xs font-semibold text-muted-foreground hover:text-primary-deep @min-[44rem]:ml-auto @min-[44rem]:w-auto @min-[44rem]:flex-col @min-[44rem]:items-stretch @min-[44rem]:gap-1.5"
        >
            <span className="flex items-center gap-1.5 text-secondary-foreground">
                <Sun className="size-4 text-primary" aria-hidden />
                Hari ini
                <span
                    className="hidden text-muted-foreground @min-[44rem]:ml-5 @min-[44rem]:inline"
                    data-numeric
                >
                    {summary}
                </span>
            </span>
            {!recovery && (
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border @min-[44rem]:flex-none">
                    <span
                        className="block h-full rounded-full bg-primary motion-safe:transition-[width]"
                        style={{
                            width: today
                                ? (finished / today) * 100 + '%'
                                : '0%',
                        }}
                    />
                </span>
            )}
            <span className="@min-[44rem]:hidden" data-numeric>
                {summary}
            </span>
        </button>
    );
}

export default function Tasks({ agenda }: { agenda: Agenda }) {
    const can = usePermissions();
    const { go, edit, setEdit, showNewTask, pending, failed } = useAgenda(
        agenda,
        'tasks',
    );
    const { board } = agenda;
    const add = () => setEdit(null);

    return (
        <>
            <Head title="Tugas" />
            <div className="animate-settle @container flex w-full min-w-0 flex-col gap-4 p-4 sm:p-6">
                <header className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-4 @min-[35rem]:grid-cols-[1fr_auto_auto] @min-[35rem]:gap-x-3">
                    <div className="min-w-0">
                        <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                            Tugas
                        </h1>
                        <p className="mt-1 text-xs text-muted-foreground @min-[24rem]:text-sm">
                            {asDate(agenda.today).toLocaleDateString('id-ID', {
                                weekday: 'long',
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric',
                            })}
                        </p>
                    </div>
                    <div className="col-start-2 row-start-2 justify-self-end @min-[35rem]:row-start-1">
                        <ViewSwitch board={!!board} go={go} />
                    </div>
                    {can('tasks') && (
                        <Button
                            className="col-start-2 row-start-1 h-10 justify-self-end text-xs font-bold shadow-teal @min-[24rem]:text-sm @min-[35rem]:col-start-3"
                            onClick={add}
                        >
                            <Plus aria-hidden />
                            Tambah tugas
                        </Button>
                    )}
                    <div className="contents gap-3 @min-[35rem]:col-span-3 @min-[35rem]:flex @min-[35rem]:flex-wrap @min-[35rem]:items-center">
                        <div className="row-start-2 w-fit">
                            <AgendaScope scope={agenda.scope} go={go} />
                        </div>
                        <div
                            className={cn(
                                'col-span-2 grid min-w-0 gap-2',
                                board
                                    ? 'w-full grid-cols-2 @min-[35rem]:w-auto @min-[35rem]:grid-cols-[auto_auto]'
                                    : 'w-auto',
                            )}
                        >
                            <KindFilter kind={agenda.kind} go={go} />
                            {board && (
                                <FilterSelect
                                    label="Tenggat tugas"
                                    value={board.due}
                                    options={deadlines}
                                    className="h-10 min-w-0 gap-1 px-2.5 text-xs @min-[30rem]:text-[0.8438rem]"
                                    onChange={(due) =>
                                        go({ due: due as Deadline })
                                    }
                                />
                            )}
                        </div>
                        {board && <TodayProgress agenda={agenda} go={go} />}
                    </div>
                </header>
                {failed && (
                    <p role="alert" className="text-sm text-destructive">
                        Agenda belum diperbarui. Coba pilih filter lagi.
                    </p>
                )}
                <div
                    aria-busy={pending}
                    key={board ? 'board' : 'list'}
                    className={cn(
                        'min-w-0 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in motion-safe:slide-in-from-bottom-1',
                        pending && 'opacity-60',
                    )}
                >
                    {board ? (
                        <TaskBoard
                            columns={board.columns}
                            today={agenda.today}
                            go={go}
                            onEdit={setEdit}
                        />
                    ) : (
                        <section
                            aria-label="My Day"
                            className="@container rounded-xl border border-border bg-card px-4 pb-4 shadow-lift sm:px-5"
                        >
                            <AgendaTabs agenda={agenda} go={go} />
                            <div className="mt-3" aria-live="polite">
                                <AgendaList
                                    agenda={agenda}
                                    go={go}
                                    onEdit={setEdit}
                                />
                            </div>
                        </section>
                    )}
                </div>
                <footer className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-primary-deep sm:text-[0.8438rem]">
                    {can('content', 'view') && (
                        <Link
                            href={content()}
                            className="inline-flex items-center gap-2 hover:underline"
                        >
                            <CalendarDays className="size-4" aria-hidden />
                            Buka kalender
                        </Link>
                    )}
                    <Link
                        href={dashboard()}
                        className="inline-flex items-center gap-1 hover:underline"
                    >
                        Ke dashboard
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
            </div>
        </>
    );
}

Tasks.layout = {
    breadcrumbs: [{ title: 'Tugas', href: tasks() }],
};
