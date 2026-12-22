import type { Auth } from './auth';

export type StageRequirement = {
    label: string;
    hint: string;
};

export type PipelineStage = {
    key: string;
    label: string;
    /** How long a lead may sit in this stage before it counts as mandek. */
    stalledAfterDays: number;
};

/**
 * The pipeline as the server defines it.
 *
 * Shared on every page so no screen keeps its own copy of the stages, their
 * tolerances, or which of them cannot be entered without a document.
 */
export type SharedPipeline = {
    stages: PipelineStage[];
    requirements: Record<string, StageRequirement | undefined>;
    channels: Record<string, string>;
    services: string[];
    /** Why a lead stops, keyed by the value stored on the record. */
    closeReasons: Record<string, { label: string; hint: string }>;
    /** Whether signing a lead hands it to Project Management. */
    handoff: boolean;
};

export type ContentStatusDef = {
    key: string;
    label: string;
    hint: string;
};

/**
 * config/content.php as the server shares it, so no screen keeps its own
 * copy of which channels publish, what they carry, or the statuses.
 */
export type SharedContent = {
    /** Key to label, in the order the form should offer them. */
    channels: Record<string, string>;
    pillars: Record<string, string>;
    types: Record<string, string>;
    statuses: ContentStatusDef[];
    stuckAfterDays: Record<string, number>;
};

/** One entry under the bell, as the server shapes it. */
export type AppNotification = {
    id: string;
    data: {
        kind: string;
        contentId?: number;
        title: string;
        body: string;
        url: string;
    };
    readAt: string | null;
    /** Full ISO timestamp. */
    at: string;
};

export type NotificationPage = {
    items: AppNotification[];
    next: string | null;
};

/** Someone a piece of work can be put down to. */
export type TeamMember = {
    name: string;
    /** False for a name the work carries that has no sign-in yet. */
    hasAccount: boolean;
    assignable: boolean;
    canOwnLead: boolean;
    /** Unfinished content they are holding. There is no capacity to measure
     *  it against yet, so the figure stands alone rather than inventing one. */
    active: number;
};

export type SharedProps = {
    name: string;
    /** The name under the icon once the app is installed on a phone. */
    shortName: string;
    auth: Auth;
    sidebarOpen: boolean;
    pipeline: SharedPipeline;
    followUpPlan: {
        followUpVia: string[];
        today: string;
        outcomes: Record<
            string,
            { label: string; days: number | null; action: string }
        >;
    };
    contentPlan: SharedContent;
    counts: {
        leads: number;
        archivedLeads: number;
        clients: number;
        content: number;
        ideas: number;
        /** Letters begun and not yet issued. */
        letters: number;
        team: number;
    } | null;
    /** Who may be put down as PJ, accounts first. */
    team: TeamMember[] | null;
    notifications:
        | (NotificationPage & {
              unread: number;
              categories: Record<string, string>;
          })
        | null;
    [key: string]: unknown;
};
