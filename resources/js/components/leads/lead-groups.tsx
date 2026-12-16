import {
    BriefcaseBusiness,
    ChevronRight,
    Layers3,
    UserRound,
} from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { ChannelIcon } from '@/components/leads/channel-icon';
import { Money } from '@/components/leads/lead-summary';
import { STAGE_DOT } from '@/components/leads/stage-mark';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { ChannelKey } from '@/data/dashboard';
import { rupiah } from '@/data/leads';
import { useInitials } from '@/hooks/use-initials';
import { cn } from '@/lib/utils';

const options = {
    tanpa: ['Tanpa grup', 'Kelompokkan'],
    pj: ['Penanggung jawab', 'Per PJ'],
    tahap: ['Tahap', 'Per tahap'],
    channel: ['Channel', 'Per channel'],
    layanan: ['Layanan', 'Per layanan'],
};

export type GroupBy = keyof typeof options;
export type LeadGroup = {
    key: string;
    label: string;
    count: number;
    value: number;
};

export function GroupSelect({
    value,
    onChange,
}: {
    value: GroupBy;
    onChange: (value: string) => void;
}) {
    return (
        <Select value={value} onValueChange={onChange}>
            <SelectTrigger
                aria-label="Kelompokkan berdasarkan"
                title="Kelompokkan berdasarkan"
                className={cn(
                    'h-auto w-full min-w-0 gap-1 rounded-md border-border bg-card px-2 py-2.5 text-xs font-semibold text-secondary-foreground shadow-lift hover:border-primary/35 data-[size=default]:h-[2.625rem] @min-[20rem]:gap-2 @min-[20rem]:px-3 @min-[20rem]:text-[0.8438rem] @min-[47rem]:w-auto @min-[47rem]:grow @min-[47rem]:px-2 @min-[58rem]:grow-0 @min-[58rem]:px-3',
                    value !== 'tanpa' &&
                        'border-primary/30 bg-primary-soft text-primary-deep dark:bg-primary-soft',
                )}
            >
                <Layers3
                    className="hidden size-4 @min-[20rem]:block"
                    aria-hidden
                />
                <SelectValue>{options[value][1]}</SelectValue>
            </SelectTrigger>
            <SelectContent>
                {Object.entries(options).map(([key, [label]]) => (
                    <SelectItem key={key} value={key}>
                        {label}
                    </SelectItem>
                ))}
            </SelectContent>
        </Select>
    );
}

function GroupMark({ by, group }: { by: GroupBy; group: LeadGroup }) {
    const initials = useInitials();

    if (by === 'tahap') {
        return (
            <span
                aria-hidden
                className={cn(
                    'size-2.5 shrink-0 rounded-full',
                    STAGE_DOT[group.key],
                )}
            />
        );
    }

    return (
        <span
            className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-[0.6875rem] font-extrabold text-primary-deep"
            aria-hidden
        >
            {by === 'channel' ? (
                <ChannelIcon channel={group.key as ChannelKey} />
            ) : by === 'layanan' ? (
                <BriefcaseBusiness className="size-3.5" />
            ) : group.key === 'tanpa' ? (
                <UserRound className="size-3.5" />
            ) : (
                initials(group.label)
            )}
        </span>
    );
}

export function LeadGroups({
    by,
    groups,
    selected,
    onSelect,
    children,
}: {
    by: GroupBy;
    groups: LeadGroup[];
    selected: string | null;
    onSelect: (key: string) => void;
    children: ReactNode;
}) {
    const [collapsed, setCollapsed] = useState(false);

    if (!groups.length) {
        return children;
    }

    return (
        <section
            aria-label={'Lead per ' + options[by][0].toLowerCase()}
            className="min-w-0 divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-lift"
        >
            {groups.map((group) => {
                const open = !collapsed && selected === group.key;

                return (
                    <div key={group.key}>
                        <h2>
                            <button
                                type="button"
                                aria-expanded={open}
                                onClick={() => {
                                    setCollapsed(open);

                                    if (group.key !== selected) {
                                        onSelect(group.key);
                                    }
                                }}
                                className={cn(
                                    'grid w-full grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-0.5 px-3.5 py-3 text-left text-sm transition-colors focus-visible:-outline-offset-2 sm:px-4 @min-[30rem]:grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] @min-[30rem]:gap-x-3',
                                    open
                                        ? 'bg-primary-soft/75'
                                        : 'hover:bg-neutral-soft',
                                )}
                            >
                                <ChevronRight
                                    aria-hidden
                                    className={cn(
                                        'row-span-2 size-4 text-muted-foreground motion-safe:transition-transform @min-[30rem]:row-span-1',
                                        open && 'rotate-90 text-primary-deep',
                                    )}
                                />
                                <span className="row-span-2 flex @min-[30rem]:row-span-1">
                                    <GroupMark by={by} group={group} />
                                </span>
                                <span
                                    className="truncate font-bold"
                                    title={group.label}
                                >
                                    {group.label}
                                </span>
                                <span
                                    className="col-start-3 row-start-2 text-xs text-muted-foreground @min-[30rem]:col-start-auto @min-[30rem]:row-start-auto"
                                    data-numeric
                                >
                                    {group.count} lead
                                </span>
                                <span
                                    className="col-start-4 row-span-2 row-start-1 text-right text-xs font-bold text-primary-deep @min-[30rem]:col-start-auto @min-[30rem]:row-span-1 @min-[30rem]:row-start-auto @min-[30rem]:min-w-40 @min-[30rem]:text-[0.8438rem]"
                                    data-numeric
                                    title={rupiah.format(group.value)}
                                >
                                    <span className="sr-only">Estimasi </span>
                                    <span className="hidden @min-[30rem]:inline">
                                        {rupiah.format(group.value)}
                                    </span>
                                    <span className="@min-[30rem]:hidden">
                                        <Money amount={group.value} />
                                    </span>
                                </span>
                            </button>
                        </h2>
                        {open && (
                            <div className="border-t border-border motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in">
                                {children}
                            </div>
                        )}
                    </div>
                );
            })}
        </section>
    );
}
