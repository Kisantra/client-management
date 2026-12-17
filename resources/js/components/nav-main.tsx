import { Link } from '@inertiajs/react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarGroup,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn, toUrl } from '@/lib/utils';
import type { NavGroup, NavItem } from '@/types';

const ROW =
    'h-11 gap-2.5 px-2.5 text-[0.8438rem] font-medium data-[active=false]:hover:bg-neutral-soft data-[active=false]:hover:text-foreground data-[active=false]:active:bg-neutral-soft data-[active=true]:font-bold md:h-8 md:[@media(min-height:56rem)]:h-9';

function pathOf(item: NavItem): string {
    const url = toUrl(item.section ?? item.href);
    const path = url.startsWith('http')
        ? new URL(url).pathname
        : url.split('?')[0];

    return path.length > 1 ? path.replace(/\/$/, '') : path;
}

function contains(item: NavItem, current: NavItem | null) {
    return (
        current !== null &&
        (item === current || !!item.children?.includes(current))
    );
}

export function NavMain({ groups = [] }: { groups: NavGroup[] }) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const { state, isMobile, setOpenMobile } = useSidebar();
    const iconsOnly = state === 'collapsed' && !isMobile;
    const close = isMobile ? () => setOpenMobile(false) : undefined;
    const nav = useRef<HTMLElement>(null);

    // The deepest match wins. For a shared URL, prefer the child over its parent.
    let here: NavItem | null = null;
    let depth = -1;

    for (const item of groups.flatMap((group) =>
        group.items.flatMap((entry) => [entry, ...(entry.children ?? [])]),
    )) {
        const path = pathOf(item);

        if (isCurrentOrParentUrl(path) && path.length >= depth) {
            here = item;
            depth = path.length;
        }
    }

    const currentTitle = here?.title;

    useEffect(() => {
        // Keep deep links in reach when the menu is taller than the screen.
        const current = nav.current?.querySelector('[data-active="true"]');
        current?.scrollIntoView({ block: 'nearest' });
    }, [currentTitle, iconsOnly]);

    return (
        <nav
            ref={nav}
            aria-label="Navigasi utama"
            className="flex flex-col gap-3 py-3 md:gap-2 md:py-1 md:[@media(min-height:56rem)]:gap-3 md:[@media(min-height:56rem)]:py-2"
        >
            {groups.map((group) => (
                <Section
                    key={group.label ?? 'utama'}
                    group={group}
                    here={here}
                    iconsOnly={iconsOnly}
                >
                    <SidebarMenu className="gap-0.5 md:gap-0 md:[@media(min-height:56rem)]:gap-0.5">
                        {group.items.map((item) =>
                            item.children?.length ? (
                                <Shelf
                                    key={item.title}
                                    item={item}
                                    here={here}
                                    iconsOnly={iconsOnly}
                                    close={close}
                                />
                            ) : (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={here === item}
                                        tooltip={item.title}
                                        className={ROW}
                                    >
                                        <Link
                                            href={item.href}
                                            prefetch
                                            onSuccess={close}
                                            aria-current={
                                                here === item
                                                    ? 'page'
                                                    : undefined
                                            }
                                            aria-label={
                                                iconsOnly
                                                    ? item.title
                                                    : undefined
                                            }
                                        >
                                            {item.icon && (
                                                <item.icon strokeWidth={1.75} />
                                            )}
                                            {!iconsOnly && (
                                                <>
                                                    <span className="min-w-0 truncate">
                                                        {item.title}
                                                    </span>
                                                    <Count
                                                        value={item.badge}
                                                        active={here === item}
                                                    />
                                                </>
                                            )}
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ),
                        )}
                    </SidebarMenu>
                </Section>
            ))}
        </nav>
    );
}

type NavState = { here: NavItem | null; iconsOnly: boolean };

function Section({
    group,
    here,
    iconsOnly,
    children,
}: NavState & { group: NavGroup; children: React.ReactNode }) {
    // A newly reached page (e.g. via search) reveals itself even in a folded section.
    const active = group.items.some((item) => contains(item, here))
        ? here?.title
        : undefined;
    const [foldedAt, setFoldedAt] = useState<string | null>(null);
    const open =
        iconsOnly ||
        foldedAt === null ||
        (active !== undefined && active !== foldedAt);

    if (!group.label) {
        return <SidebarGroup className="px-2 py-0">{children}</SidebarGroup>;
    }

    return (
        <Collapsible
            asChild
            open={open}
            onOpenChange={(next) => setFoldedAt(next ? null : (active ?? ''))}
        >
            <SidebarGroup className="px-2 py-0">
                {iconsOnly ? (
                    <span
                        className="mx-1 mb-2 h-px bg-sidebar-border"
                        aria-hidden
                    />
                ) : (
                    <CollapsibleTrigger
                        className={cn(
                            'group/section flex h-10 w-full items-center gap-2 rounded-sm px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground md:h-6 md:[@media(min-height:56rem)]:h-7',
                            !open &&
                                active &&
                                'bg-sidebar-accent text-sidebar-accent-foreground',
                        )}
                    >
                        {group.label}
                        <span
                            aria-hidden
                            className="h-px flex-1 bg-sidebar-border"
                        />
                        {!open && active && (
                            <span className="min-w-0 truncate font-bold">
                                {active}
                            </span>
                        )}
                        <ChevronDown
                            aria-hidden
                            className="size-3.5 shrink-0 transition-transform group-data-[state=closed]/section:-rotate-90 motion-reduce:transition-none"
                        />
                    </CollapsibleTrigger>
                )}
                <CollapsibleContent className="nav-disclosure">
                    {children}
                </CollapsibleContent>
            </SidebarGroup>
        </Collapsible>
    );
}

function Shelf({
    item,
    here,
    iconsOnly,
    close,
}: NavState & { item: NavItem; close?: () => void }) {
    const holds = contains(item, here);
    const [expanded, setExpanded] = useState(holds);

    // A collapsed rail has no room for indented links. Open them beside the icon.
    if (iconsOnly) {
        return (
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            isActive={holds}
                            className={ROW}
                            aria-label={item.title}
                            tooltip={item.title}
                        >
                            {item.icon && <item.icon strokeWidth={1.75} />}
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                        side="right"
                        align="start"
                        sideOffset={8}
                        className="w-48"
                    >
                        <DropdownMenuLabel className="text-xs text-muted-foreground">
                            {item.title}
                        </DropdownMenuLabel>
                        {item.children?.map((child) => (
                            <DropdownMenuItem key={child.title} asChild>
                                <Link
                                    href={child.href}
                                    prefetch
                                    aria-current={
                                        here === child ? 'page' : undefined
                                    }
                                    className="aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-bold aria-[current=page]:text-sidebar-accent-foreground"
                                >
                                    {child.title}
                                </Link>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        );
    }

    return (
        <Collapsible asChild open={expanded} onOpenChange={setExpanded}>
            <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                        isActive={holds && !expanded}
                        className={cn(ROW, holds && 'font-bold')}
                    >
                        {item.icon && <item.icon strokeWidth={1.75} />}
                        <span className="min-w-0 truncate">{item.title}</span>
                        <ChevronRight
                            className={cn(
                                'shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
                                expanded && 'rotate-90',
                            )}
                            aria-hidden
                        />
                        <Count value={item.badge} active={holds && !expanded} />
                    </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent className="nav-disclosure">
                    <SidebarMenuSub className="mr-0 ml-4.5 gap-0.5 pr-0">
                        {item.children?.map((child) => (
                            <SidebarMenuSubItem key={child.title}>
                                <SidebarMenuSubButton
                                    asChild
                                    isActive={here === child}
                                    className="h-10 text-[0.8438rem] font-medium data-[active=false]:hover:bg-neutral-soft data-[active=false]:hover:text-foreground data-[active=true]:font-bold md:h-8"
                                >
                                    <Link
                                        href={child.href}
                                        prefetch
                                        onSuccess={close}
                                        aria-current={
                                            here === child ? 'page' : undefined
                                        }
                                    >
                                        <span className="min-w-0 truncate">
                                            {child.title}
                                        </span>
                                        <Count
                                            value={child.badge}
                                            active={here === child}
                                        />
                                    </Link>
                                </SidebarMenuSubButton>
                            </SidebarMenuSubItem>
                        ))}
                    </SidebarMenuSub>
                </CollapsibleContent>
            </SidebarMenuItem>
        </Collapsible>
    );
}

function Count({ value, active }: { value?: number; active: boolean }) {
    if (!value) {
        return null;
    }

    return (
        <span
            className={cn(
                'ml-auto shrink-0 text-xs font-semibold tabular-nums',
                active ? 'text-current' : 'text-muted-foreground',
            )}
            data-numeric
        >
            {value.toLocaleString('id-ID')}
        </span>
    );
}
