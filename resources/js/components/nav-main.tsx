import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import { useState } from 'react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    SidebarGroup,
    SidebarGroupLabel,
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
    'h-9 text-[0.8438rem] font-medium data-[active=false]:hover:bg-neutral-soft data-[active=false]:hover:text-foreground data-[active=false]:active:bg-neutral-soft data-[active=true]:font-bold';

/** The path an item stands for: its own section, or where it links. */
function pathOf(item: NavItem): string {
    const url = toUrl(item.section ?? item.href);
    const path = url.startsWith('http')
        ? new URL(url).pathname
        : url.split('?')[0];

    return path.length > 1 ? path.replace(/\/$/, '') : path;
}

/**
 * The rail's navigation.
 *
 * Teal in here means one thing and only one thing: this is the page you are
 * on. So exactly one row is lit. Every place owns its path and everything
 * under it, and when several own the current page the deepest one wins:
 * Kalender owns /content and every piece in it, but on /content/berita it is
 * Berita Terbaru that is lit, not both. Where a sub-nav and its shelf stand
 * for the same path, the sub-nav's row wins, because that is the one the
 * reader can see.
 *
 * Hover is the quiet neutral instead of teal, because a rail where the row
 * under the pointer looks like the row you are standing on cannot answer the
 * only question it exists to answer.
 */
export function NavMain({ groups = [] }: { groups: NavGroup[] }) {
    const { isCurrentOrParentUrl } = useCurrentUrl();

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

    return (
        <>
            {groups.map((group, index) => (
                <SidebarGroup
                    key={group.label ?? `group-${index}`}
                    className="px-2 py-0"
                >
                    {/* A heading, not a banner. Uppercase with wide
                        tracking made every group announce itself as loudly as
                        the items under it; at this weight it names the group
                        and gets out of the way. */}
                    {group.label ? (
                        <SidebarGroupLabel className="h-5 px-2 text-xs font-semibold text-muted-foreground">
                            {group.label}
                        </SidebarGroupLabel>
                    ) : null}
                    <SidebarMenu className="gap-0.5">
                        {group.items.map((item) =>
                            item.children?.length ? (
                                <Shelf
                                    key={item.title}
                                    item={item}
                                    here={here}
                                />
                            ) : (
                                <SidebarMenuItem key={item.title}>
                                    <SidebarMenuButton
                                        asChild
                                        isActive={here === item}
                                        tooltip={{ children: item.title }}
                                        className={ROW}
                                    >
                                        <Link href={item.href} prefetch>
                                            {item.icon && (
                                                <item.icon strokeWidth={1.75} />
                                            )}
                                            <span>{item.title}</span>
                                            <Count
                                                value={item.badge}
                                                active={here === item}
                                                className="ml-auto"
                                            />
                                        </Link>
                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ),
                        )}
                    </SidebarMenu>
                </SidebarGroup>
            ))}
        </>
    );
}

/**
 * An item with a sub-nav: a shelf rather than a page. Its row folds the
 * places inside it open and shut, and opens itself when you are standing in
 * one of them.
 *
 * Open, the place you are on is lit inside it and the shelf only carries the
 * weight of a parent. Shut, or with the rail down to icons, nothing inside is
 * visible, so the shelf takes the teal for them.
 */
function Shelf({ item, here }: { item: NavItem; here: NavItem | null }) {
    const holds =
        here !== null && (here === item || !!item.children?.includes(here));
    const [open, setOpen] = useState(holds);
    const { state, isMobile } = useSidebar();
    const iconsOnly = state === 'collapsed' && !isMobile;
    const showsCount = (item.badge ?? 0) > 0;

    return (
        <Collapsible
            asChild
            open={open}
            onOpenChange={setOpen}
            className="group/collapsible"
        >
            <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                    <SidebarMenuButton
                        isActive={holds && (!open || iconsOnly)}
                        tooltip={{ children: item.title }}
                        className={cn(ROW, holds && 'font-bold')}
                    >
                        {item.icon && <item.icon strokeWidth={1.75} />}
                        <span>{item.title}</span>
                        <Count
                            value={item.badge}
                            active={holds && !open}
                            className="ml-auto"
                        />
                        <ChevronRight
                            className={cn(
                                'size-4 shrink-0 transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90',
                                !showsCount && 'ml-auto',
                            )}
                            strokeWidth={2}
                            aria-hidden
                        />
                    </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                    <SidebarMenuSub>
                        {item.children?.map((child) => (
                            <SidebarMenuSubItem key={child.title}>
                                <SidebarMenuSubButton
                                    asChild
                                    isActive={here === child}
                                    className="h-8 text-[0.8438rem] font-medium data-[active=false]:hover:bg-neutral-soft data-[active=false]:hover:text-foreground data-[active=true]:font-bold"
                                >
                                    <Link href={child.href} prefetch>
                                        <span>{child.title}</span>
                                        <Count
                                            value={child.badge}
                                            active={here === child}
                                            className="ml-auto"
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

/**
 * A size, not an alarm. Every one of these counts says how much of something
 * there is. Plain numerals on a shared right edge; the current row's take its
 * ink, so the count is never louder than the row it belongs to. A zero is
 * left off: on a rail of a dozen rows it was three more figures saying
 * nothing.
 */
function Count({
    value,
    active,
    className,
}: {
    value: number | undefined;
    active: boolean;
    className?: string;
}) {
    if (!value) {
        return null;
    }

    return (
        <span
            className={cn(
                'text-xs font-semibold group-data-[collapsible=icon]:hidden',
                active ? 'text-current' : 'text-muted-foreground',
                className,
            )}
            data-numeric
        >
            {value}
        </span>
    );
}
