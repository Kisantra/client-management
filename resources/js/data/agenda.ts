import type { ChannelKey } from '@/data/dashboard';

export type TaskKind = 'task' | 'content' | 'followup' | 'recovery';
export type AgendaTab = 'today' | 'late' | 'upcoming' | 'done';

export type Progress = 'todo' | 'doing' | 'done';
export type Deadline = 'all' | 'today' | 'late' | 'upcoming';

export type TaskColumn = {
    key: Progress;
    label: string;
    count: number;
    page: number;
    last: number;
    items: AgendaItem[];
};

export type AgendaItem = {
    kind: TaskKind;
    id: number;
    title: string;
    channels: ChannelKey[];
    owner: string | null;
    due: string;
    time: string | null;
    done: boolean;
    inProgress: boolean;
    links?: Partial<Record<ChannelKey, string>>;
    detail: string | null;
    note: string | null;
    outcome: string | null;
    leadId: number | null;
    recovery?: {
        eventId: number;
        priority: 'aktif' | 'jatuh-tempo';
        closed: string | null;
        revisitOn: string | null;
    };
    assignee: number | null;
    destinations: Progress[];
    editable: boolean;
    deletable: boolean;
};

export type Agenda = {
    board: {
        columns: TaskColumn[];
        due: Deadline;
    } | null;
    today: string;
    hour: number;
    scope: 'team' | 'mine';
    tab: AgendaTab;
    kind: TaskKind | 'all';
    counts: Record<TaskKind | 'all', Record<AgendaTab | 'finished', number>>;
    page: number;
    last: number;
    members: { id: number; name: string }[];
    items: AgendaItem[];
};

export const kinds = {
    task: 'Tugas manual',
    content: 'Konten',
    followup: 'Follow-up',
    recovery: 'Recovery lead',
};

export const tabNames = {
    today: 'Hari ini',
    late: 'Terlambat',
    upcoming: 'Mendatang',
    done: 'Selesai',
};
