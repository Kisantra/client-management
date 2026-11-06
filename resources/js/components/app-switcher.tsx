import { Link, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    Check,
    ChevronsUpDown,
    ExternalLink,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import AppLogoIcon from '@/components/app-logo-icon';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useIsMobile } from '@/hooks/use-mobile';
import { cn } from '@/lib/utils';
import { dashboard } from '@/routes';
import type { KisantraApp } from '@/types';

/**
 * The company's other systems, one hop away, for sessions that did not come
 * through Kisantra Platform. Each opens in its own tab: without the platform
 * they are separate sites with separate sessions, and switching should never
 * cost this app its open work. Through the platform, the list is the user's
 * own apps and each opens in this tab, already signed in (see below).
 */
const APPS: {
    name: string;
    /** Where the jump lands, spelled out so nobody guesses. */
    caption: string;
    url: string;
    /** The sister site's logo tile: the shared mark on its own base colour. */
    tile: string;
}[] = [
    {
        name: 'Project Management',
        caption: 'dev.kisantra.com',
        url: 'https://dev.kisantra.com/',
        tile: 'bg-brand-project',
    },
    {
        name: 'Attendance',
        caption: 'attendance.kisantra.com',
        url: 'https://attendance.kisantra.com',
        tile: 'bg-brand-attendance',
    },
];

/**
 * The logo block doubles as the way between apps: click it and pick where to
 * go. Its old job — back to the dashboard — survives as the first entry, so
 * the reflex of clicking the logo to go home still works.
 *
 * It is given a resting surface, which the user menu at the other end of the
 * sidebar is not, and the difference is deliberate. An avatar in a corner is a
 * menu everybody has already learned; a company wordmark is a wordmark, and
 * nothing about it suggests the other systems are one click behind it. The
 * feature is the one here that cannot be guessed, so it is the one that gets
 * drawn as a control: a hairline and a recessed fill at rest, a tooltip naming
 * what it does, and the chevron in ink rather than grey.
 *
 * Neutral, never teal. Teal on this rail means the page you are on, and a
 * permanently teal header would claim to be the current page forever.
 */
export function AppSwitcher() {
    const { state } = useSidebar();
    const isMobile = useIsMobile();
    const { sso } = usePage().props;

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <SidebarMenuButton
                            size="lg"
                            /* Collapsed, the rail is the logo tile and nothing
                               else — a frame drawn tight around it would only
                               fight its own corners. */
                            className="border border-sidebar-border bg-background transition-colors group-data-[collapsible=icon]:border-transparent group-data-[collapsible=icon]:bg-transparent hover:bg-neutral-soft hover:text-foreground data-[state=open]:bg-neutral-soft"
                            aria-label="Pindah aplikasi"
                            title="Pindah aplikasi"
                        >
                            <AppLogo />
                            <ChevronsUpDown className="ml-auto size-4 text-secondary-foreground" />
                        </SidebarMenuButton>
                    </DropdownMenuTrigger>

                    <DropdownMenuContent
                        className="w-(--radix-dropdown-menu-trigger-width) min-w-60 rounded-lg"
                        align="start"
                        side={
                            isMobile
                                ? 'bottom'
                                : state === 'collapsed'
                                  ? 'right'
                                  : 'bottom'
                        }
                    >
                        <DropdownMenuLabel className="text-[0.6875rem] font-bold tracking-[0.12em] text-muted-foreground uppercase">
                            Aplikasi perusahaan
                        </DropdownMenuLabel>

                        <DropdownMenuItem asChild>
                            <Link
                                href={dashboard()}
                                prefetch
                                className="flex items-center gap-2.5"
                            >
                                <AppLogoIcon className="size-8 shrink-0" />
                                <AppRow
                                    name="Client Management"
                                    caption="Aplikasi ini"
                                />
                                <Check
                                    className="ml-auto size-4 text-primary"
                                    aria-hidden
                                />
                            </Link>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        {sso ? (
                            <>
                                {sso.apps
                                    .filter((app) => !isHere(app))
                                    .map((app) => (
                                        <DropdownMenuItem
                                            key={app.slug}
                                            asChild
                                        >
                                            <a
                                                href={`${app.url.replace(/\/+$/, '')}/sso/login`}
                                                className="flex items-center gap-2.5"
                                            >
                                                <AppMark app={app} />
                                                <AppRow
                                                    name={app.name}
                                                    caption={host(app.url)}
                                                />
                                            </a>
                                        </DropdownMenuItem>
                                    ))}

                                <DropdownMenuSeparator />

                                <DropdownMenuItem asChild>
                                    <a
                                        href={sso.launcher}
                                        className="flex items-center gap-2.5"
                                    >
                                        <ArrowUpRight
                                            className="size-4 text-muted-foreground"
                                            aria-hidden
                                        />
                                        Semua aplikasi
                                    </a>
                                </DropdownMenuItem>
                            </>
                        ) : (
                            APPS.map((app) => (
                                <DropdownMenuItem key={app.url} asChild>
                                    <a
                                        href={app.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="flex items-center gap-2.5"
                                    >
                                        <AppLogoIcon
                                            className={cn('size-8', app.tile)}
                                        />
                                        <AppRow
                                            name={app.name}
                                            caption={app.caption}
                                        />
                                        <ExternalLink
                                            className="ml-auto size-3.5 text-muted-foreground"
                                            aria-hidden
                                        />
                                    </a>
                                </DropdownMenuItem>
                            ))
                        )}
                    </DropdownMenuContent>
                </DropdownMenu>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}

function AppRow({ name, caption }: { name: string; caption: string }) {
    return (
        <span className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate text-[0.8438rem] font-bold">{name}</span>
            <span className="truncate text-[0.6875rem] text-muted-foreground">
                {caption}
            </span>
        </span>
    );
}

// The shared Kisantra K (Kisantra Platform DESIGN.md §4).
const K_STEM =
    'M40 40.1A6.5 6.5 0 0 1 46.5 33.6L62.4 33.6A6.5 6.5 0 0 1 68.9 40.1L68.9 60.6A23.4 23.4 0 0 0 92.3 84L116 84A4 4 0 0 1 120 88L120 122.04A4.4 4.4 0 0 1 115.6 126.44L82.4 126.44A4.4 4.4 0 0 1 78 122.04L78 97A9.1 12.3 0 0 0 68.9 84.7L68.9 101.7A25.5 25.5 0 0 1 49.58 126.44L42.5 126.44A2.5 2.5 0 0 1 40 123.94Z';
const K_ARM =
    'M81.33 37.1A3.5 3.5 0 0 1 84.83 33.6L114.12 33.6Q118.12 33.6 118.06 37.6A37.5 37.5 0 0 1 86.33 72.17Q81.33 72.55 81.33 67.55Z';

/** Another app's logo as the launcher draws it: white K on its tile, arm in its own shade. */
function AppMark({ app }: { app: Pick<KisantraApp, 'tile' | 'arm'> }) {
    return (
        <span
            aria-hidden
            // The hairline keeps a dark tile (Watchpost) apart from a dark menu.
            className="block size-8 shrink-0 overflow-hidden rounded-lg ring-1 ring-border ring-inset"
            style={{ background: app.tile }}
        >
            <svg viewBox="0 0 160 160" className="block size-full">
                <path d={K_STEM} fill="#fff" />
                <path d={K_ARM} fill={app.arm} />
            </svg>
        </span>
    );
}

function isHere(app: KisantraApp): boolean {
    try {
        return new URL(app.url).origin === window.location.origin;
    } catch {
        return false;
    }
}

function host(url: string): string {
    try {
        return new URL(url).host;
    } catch {
        return url;
    }
}
