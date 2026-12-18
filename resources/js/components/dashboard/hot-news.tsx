import { Link } from '@inertiajs/react';
import { ArrowRight, ArrowUpRight, ChevronDown, FileText } from 'lucide-react';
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
    return (
        <Panel
            title="Berita terhangat"
            className="p-4 sm:p-5"
            meta={
                edition && (
                    <time dateTime={edition.date}>
                        {dayLabel(edition.date)}
                    </time>
                )
            }
            footer={
                <div className="flex flex-wrap items-center justify-between gap-2 text-[0.8438rem] font-bold text-primary-deep">
                    {edition?.briefId && (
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
            {edition ? (
                <ul className="-mt-2 divide-y divide-border">
                    {edition.items.map((item) => (
                        <li key={item.id} className="py-3">
                            <NewsHeadline item={item} />
                        </li>
                    ))}
                </ul>
            ) : (
                <p className="pb-4 text-sm text-muted-foreground">
                    Belum ada berita pilihan dalam tujuh hari terakhir.
                </p>
            )}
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
