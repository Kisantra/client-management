import { usePage } from '@inertiajs/react';
import {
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
import {
    settings as letterSettings,
    templates as letterTemplates,
} from '@/routes/letters';
import type { NavGroup, SharedProps } from '@/types';

/**
 * The rail in three groups, one per kind of work: the pipeline of leads,
 * clients and their letters; the content that feeds it, in the order a piece
 * runs (a story comes in, becomes an idea, goes on the calendar, is
 * measured); and the team's own records. The pipeline comes first because it
 * is where the team spends the day. Where a page sits says what it is for.
 *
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
            ],
        },
        {
            label: 'Pipeline',
            items: [
                {
                    title: 'Leads',
                    href: leads(),
                    icon: Users,
                    badge: counts?.leads ?? 0,
                },
                {
                    title: 'Client',
                    href: clients(),
                    icon: Briefcase,
                    badge: counts?.clients ?? 0,
                },
                {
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
            ],
        },
        {
            label: 'Konten',
            items: [
                {
                    title: 'Berita Terbaru',
                    href: contentNews(),
                    icon: Newspaper,
                    section: '/content/berita',
                },
                {
                    title: 'Brief Harian',
                    href: contentBrief(),
                    icon: ScrollText,
                    section: '/content/brief',
                },
                {
                    title: 'Ide Konten',
                    href: contentIdeas(),
                    icon: Lightbulb,
                    section: '/content/ide',
                    badge: counts?.ideas ?? 0,
                },
                {
                    title: 'Kalender',
                    href: content(),
                    icon: CalendarDays,
                    // Still in production: everything not yet live.
                    badge: counts?.content ?? 0,
                },
                {
                    title: 'Performa',
                    href: performance(),
                    icon: ChartNoAxesColumn,
                },
            ],
        },
        {
            label: 'Tim',
            items: [
                {
                    title: 'Tugas',
                    href: tasks(),
                    icon: ListChecks,
                },
                {
                    title: 'Laporan',
                    href: report(),
                    icon: FileText,
                },
                {
                    title: 'Aktivitas',
                    href: activity(),
                    icon: History,
                },
                {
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
    const { counts } = usePage<SharedProps>().props;
    const navGroups = buildNav(counts);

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

                <SidebarContent className="gap-5 pt-2">
                    <NavMain groups={navGroups} />
                </SidebarContent>

                {/* The install guide sits just above the account: a place
                    about this device rather than about the work. */}
                <SidebarFooter className="gap-1 border-t border-sidebar-border pt-2">
                    <InstallGuideRow />
                    <NavUser />
                </SidebarFooter>
            </Sidebar>

            {/* Outside the rail: on a phone the rail is a sheet that is not
                drawn until opened, and the guide is opened from the
                dashboard there. */}
            <InstallGuide />
        </>
    );
}
