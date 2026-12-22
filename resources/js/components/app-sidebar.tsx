import { usePage } from '@inertiajs/react';
import {
    Archive,
    Briefcase,
    CalendarDays,
    ChartNoAxesColumn,
    FileText,
    History,
    LayoutGrid,
    Lightbulb,
    ListChecks,
    Mail,
    Newspaper,
    ScrollText,
    Users,
    UsersRound,
} from 'lucide-react';
import { AppSwitcher } from '@/components/app-switcher';
import { InstallGuide, InstallGuideRow } from '@/components/install-guide';
import { NavMain } from '@/components/nav-main';
import { NavUser } from '@/components/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
} from '@/components/ui/sidebar';
import { usePermissions } from '@/hooks/use-permissions';
import {
    activity,
    clients,
    content,
    dashboard,
    leads,
    letters,
    performance,
    report,
    tasks,
    team,
} from '@/routes';
import {
    brief as contentBrief,
    ideas as contentIdeas,
    news as contentNews,
} from '@/routes/content';
import { archive as leadArchive } from '@/routes/leads';
import {
    settings as letterSettings,
    templates as letterTemplates,
} from '@/routes/letters';
import type { NavGroup, SharedProps } from '@/types';

/**
 * Personal settings are not here. They belong to the person, not the work,
 * and live in the account menu at the foot of the rail.
 *
 * `counts` comes from the server on every page, so every count on the rail is
 * a real total.
 */
function buildNav(counts: SharedProps['counts']): NavGroup[] {
    return [
        {
            items: [
                { title: 'Dashboard', href: dashboard(), icon: LayoutGrid },
                {
                    module: 'tasks',
                    title: 'Tugas',
                    href: tasks(),
                    icon: ListChecks,
                },
            ],
        },
        {
            label: 'Pipeline',
            items: [
                {
                    module: 'leads',
                    title: 'Leads',
                    href: leads(),
                    icon: Users,
                    badge: counts?.leads ?? 0,
                },
                {
                    module: 'leads',
                    title: 'Client',
                    href: clients(),
                    icon: Briefcase,
                    badge: counts?.clients ?? 0,
                },
                {
                    module: 'letters',
                    title: 'Surat',
                    href: letters(),
                    icon: Mail,
                    // Drafts: what is begun and not yet sent.
                    badge: counts?.letters ?? 0,
                    children: [
                        { title: 'Daftar Surat', href: letters() },
                        {
                            title: 'Template',
                            href: letterTemplates(),
                        },
                        {
                            title: 'Pengaturan',
                            href: letterSettings(),
                        },
                    ],
                },
                {
                    module: 'leads',
                    title: 'Arsip Leads',
                    href: leadArchive(),
                    icon: Archive,
                    badge: counts?.archivedLeads ?? 0,
                },
            ],
        },
        {
            label: 'Konten',
            items: [
                {
                    module: 'content',
                    title: 'Berita Terbaru',
                    href: contentNews(),
                    icon: Newspaper,
                    section: '/content/berita',
                },
                {
                    module: 'content',
                    title: 'Brief Harian',
                    href: contentBrief(),
                    icon: ScrollText,
                    section: '/content/brief',
                },
                {
                    module: 'content',
                    title: 'Ide Konten',
                    href: contentIdeas(),
                    icon: Lightbulb,
                    section: '/content/ide',
                    badge: counts?.ideas ?? 0,
                },
                {
                    module: 'content',
                    title: 'Kalender',
                    href: content(),
                    icon: CalendarDays,
                    // Still in production: everything not yet live.
                    badge: counts?.content ?? 0,
                },
            ],
        },
        {
            label: 'Laporan',
            items: [
                {
                    module: 'performance',
                    title: 'Performa Konten',
                    href: performance(),
                    icon: ChartNoAxesColumn,
                },
                {
                    module: 'reports',
                    title: 'Laporan Berkala',
                    href: report(),
                    icon: FileText,
                },
            ],
        },
        {
            label: 'Tim',
            items: [
                {
                    module: 'activity',
                    title: 'Aktivitas',
                    href: activity(),
                    icon: History,
                },
                {
                    module: 'team',
                    title: 'Anggota',
                    href: team(),
                    icon: UsersRound,
                    badge: counts?.team ?? 0,
                },
            ],
        },
    ];
}

export function AppSidebar() {
    const can = usePermissions();
    const { counts, auth } = usePage<SharedProps>().props;
    const hasRole = Boolean(auth.user.access_role);
    const navGroups = buildNav(counts)
        .map((group) => ({
            ...group,
            items: group.items
                .filter((item) => !item.module || can(item.module, 'view'))
                .map((item) =>
                    item.module === 'letters' && !can('letters')
                        ? { ...item, children: undefined }
                        : item,
                ),
        }))
        .filter((group) => group.items.length);

    return (
        <>
            <Sidebar collapsible="icon" variant="inset">
                {/*
                 | Three zones, each closed by a hairline: who this is (and
                 | the door to the company's other apps), where you can go,
                 | and who you are. The rail is taller than the list of
                 | places, and without the rules the leftover space read as
                 | something missing rather than as room to spare.
                 */}
                <SidebarHeader className="border-b border-sidebar-border pb-2">
                    <AppSwitcher />
                </SidebarHeader>

                <SidebarContent className="overflow-x-hidden overscroll-contain group-data-[collapsible=icon]:overflow-y-auto">
                    <NavMain groups={navGroups} />
                </SidebarContent>

                {/* The install guide sits just above the account: a place
                    about this device rather than about the work. */}
                <SidebarFooter className="gap-1 border-t border-sidebar-border pt-2 md:gap-0 md:[@media(min-height:56rem)]:gap-1">
                    {hasRole && <InstallGuideRow />}
                    <NavUser />
                </SidebarFooter>
            </Sidebar>

            {/* Outside the rail: on a phone the rail is a sheet that is not
                drawn until opened, and the guide is opened from the
                dashboard there. */}
            {hasRole && <InstallGuide />}
        </>
    );
}
