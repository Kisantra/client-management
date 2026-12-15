import type { ChannelKey } from '@/data/dashboard';

export type TaskKind = 'task' | 'content' | 'followup';
export type AgendaTab = 'today' | 'late' | 'upcoming' | 'done';

export type AgendaItem = {
    kind: TaskKind;
    id: number;
    title: string;
    channels: ChannelKey[];
    owner: string | null;
    due: string;
    time: string | null;
    done: boolean;
    detail: string | null;
    note: string | null;
    leadId: number | null;
    assignee: number | null;
    editable: boolean;
    deletable: boolean;
};

export type Agenda = {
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
};

export const tabNames = {
    today: 'Hari ini',
    late: 'Terlambat',
    upcoming: 'Mendatang',
    done: 'Selesai',
};
