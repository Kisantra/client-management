import { router } from '@inertiajs/react';
import { useState } from 'react';
import type { Agenda, AgendaItem, Deadline, Progress } from '@/data/agenda';
import { dashboard, tasks } from '@/routes';

type Selection = Partial<Pick<Agenda, 'scope' | 'tab' | 'kind' | 'page'>> & {
    view?: 'daftar' | 'papan';
    due?: Deadline;
    column?: Progress;
};
export type AgendaChange = (change: Selection) => void;

export function agendaParams(
    agenda: Agenda,
    change: Selection = {},
    defaultScope: Agenda['scope'] = 'team',
) {
    const { tab, kind, scope } = { ...agenda, ...change };

    return {
        agenda: tab === 'today' ? undefined : tab,
        scope: scope === defaultScope ? undefined : scope,
        kind: kind === 'all' ? undefined : kind,
        agendaPage: change.page,
    };
}

function taskParams(agenda: Agenda, change: Selection) {
    const view = change.view ?? (agenda.board ? 'papan' : 'daftar');
    const params = agendaParams(agenda, change);

    if (view === 'daftar') {
        const deadline = agenda.board?.due;

        return {
            ...params,
            view,
            agenda: deadline && deadline !== 'all' ? deadline : params.agenda,
        };
    }

    const fromList =
        agenda.tab === 'late' || agenda.tab === 'upcoming' ? agenda.tab : 'all';
    const due = change.due ?? agenda.board?.due ?? fromList;
    const pages: Record<string, number> = {};

    if (change.column) {
        for (const column of agenda.board?.columns ?? []) {
            const page =
                column.key === change.column ? change.page : column.page;

            if (page && page > 1) {
                pages[column.key + 'Page'] = page;
            }
        }
    }

    return {
        view,
        scope: params.scope,
        kind: params.kind,
        due: due === 'all' ? undefined : due,
        ...pages,
    };
}

/** Shared navigation and editor state for the dashboard and the full task page. */
export function useAgenda(agenda: Agenda, surface: 'dashboard' | 'tasks') {
    const [edit, setEdit] = useState<AgendaItem | null | undefined>(undefined);
    const [pending, setPending] = useState(false);
    const [failed, setFailed] = useState(false);
    const full = surface === 'tasks';
    const go: AgendaChange = (change) => {
        router.get(
            full ? tasks.url() : dashboard.url(),
            full
                ? taskParams(agenda, change)
                : agendaParams(agenda, change, 'mine'),
            {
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
            },
        );
    };

    function showNewTask(date: string, assignedToMe: boolean) {
        const tab =
            date === agenda.today
                ? 'today'
                : date < agenda.today
                  ? 'late'
                  : 'upcoming';
        const kind = agenda.kind === 'all' ? 'all' : 'task';
        const scope = assignedToMe ? agenda.scope : 'team';

        if (agenda.board) {
            const due = agenda.board.due === 'all' ? 'all' : tab;

            if (
                kind !== agenda.kind ||
                scope !== agenda.scope ||
                due !== agenda.board.due ||
                agenda.board.columns[0].page !== 1
            ) {
                go({ kind, scope, due });
            }
        } else if (
            tab !== agenda.tab ||
            kind !== agenda.kind ||
            scope !== agenda.scope ||
            agenda.page !== 1
        ) {
            go({ tab, kind, scope });
        }
    }

    return { go, pending, failed, edit, setEdit, showNewTask };
}
