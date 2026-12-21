import { Link } from '@inertiajs/react';
import {
    ArrowRight,
    ArrowUpRight,
    ChevronDown,
    FileText,
    Newspaper,
} from 'lucide-react';
import { Panel } from '@/components/dashboard/panel';
import { NewsCover } from '@/components/news-cover';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { dayLabel } from '@/data/content';
import type { NewsRow } from '@/data/ideas';
import { brief, news } from '@/routes/content';

export type NewsEdition = {
    date: string;
    briefId: number | null;
    items: NewsRow[];
};

export function HotNews({ edition }: { edition: NewsEdition | null }) {
    if (!edition) {
        return (
            <section
                aria-label="Berita terhangat"
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-card px-4 py-2.5 text-xs"
            >
                <h2 className="flex items-center gap-2 text-[0.8438rem] font-bold">
                    <Newspaper aria-hidden className="size-4 text-primary" />
                    Berita terhangat
                </h2>
                <Link
                    href={news()}
                    className="ml-auto inline-flex min-h-7 items-center gap-1 font-bold text-primary-deep hover:underline @min-[36rem]/dashboard:order-last"
                >
                    Semua berita <ArrowRight className="size-3.5" aria-hidden />
                </Link>
                <p className="w-full text-muted-foreground @min-[36rem]/dashboard:w-auto">
                    Belum ada berita pilihan dalam tujuh hari terakhir.
                </p>
            </section>
        );
    }

    return (
        <Panel
            title="Berita terhangat"
            icon={Newspaper}
            className="@container p-4"
            meta={<time dateTime={edition.date}>{dayLabel(edition.date)}</time>}
            footer={
                <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8438rem] font-bold text-primary-deep">
                    {edition.briefId && (
                        <Link
                            href={brief(edition.briefId)}
                            className="inline-flex items-center gap-1.5 hover:underline"
                        >
                            <FileText className="size-4" aria-hidden />
                            Brief Harian
                        </Link>
                    )}
                    <Link
                        href={news()}
                        className="ml-auto inline-flex items-center gap-1.5 hover:underline"
                    >
                        Semua berita
                        <ArrowRight className="size-4" aria-hidden />
                    </Link>
                </div>
            }
        >
            <ul className="-mt-2 divide-y divide-border @min-[54rem]:grid @min-[54rem]:grid-cols-2 @min-[54rem]:items-start @min-[54rem]:gap-x-6 @min-[54rem]:divide-none">
                {edition.items.map((item) => (
                    <li key={item.id} className="py-3 only:col-span-full">
                        <NewsHeadline item={item} />
                    </li>
                ))}
            </ul>
        </Panel>
    );
}

function NewsHeadline({ item }: { item: NewsRow }) {
    const heading = (
        <>
            <NewsCover image={item.image} className="w-16 shrink-0 sm:w-20" />
            <span className="min-w-0 flex-1">
                <span className="mb-1 block truncate text-xs font-semibold text-muted-foreground">
                    {item.source}
                </span>
                <span className="block text-sm leading-snug font-bold tracking-[-0.01em] text-balance wrap-anywhere group-hover:text-primary-deep">
                    {item.title}
                </span>
            </span>
        </>
    );

    const row = 'group flex w-full items-center gap-3 rounded-md text-left';

    if (!item.summary) {
        return item.url ? (
            <a
                className={row}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
            >
                {heading}
                <ArrowUpRight
                    className="size-4 shrink-0 text-muted-foreground"
                    aria-hidden
                />
            </a>
        ) : (
            <div className="flex items-center gap-3">{heading}</div>
        );
    }

    return (
        <Collapsible>
            <CollapsibleTrigger className={row}>
                {heading}
                <ChevronDown
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground group-data-[state=open]:rotate-180 group-data-[state=open]:text-primary"
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-3 text-[0.8438rem] leading-relaxed text-secondary-foreground">
                <p className="max-w-[75ch] wrap-anywhere">{item.summary}</p>
                {item.url && (
                    <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 font-bold text-primary-deep hover:underline"
                    >
                        Baca artikel asli
                        <ArrowUpRight className="size-4" aria-hidden />
                    </a>
                )}
            </CollapsibleContent>
        </Collapsible>
    );
}
