import { Head, Link, router } from '@inertiajs/react';
import {
    Check,
    ExternalLink,
    Lightbulb,
    Newspaper,
    Search,
    SlidersHorizontal,
} from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { CountChip } from '@/components/count-chip';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { dayLabel, toIso } from '@/data/content';
import type { NewsRow } from '@/data/ideas';
import { TODAY } from '@/data/leads';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { content as contentIndex } from '@/routes';
import { ideas as ideasIndex, news as newsIndex } from '@/routes/content';
import { idea as saveIdea } from '@/routes/content/news';

/** What the feed is allowed to show, so the page can say it out loud. */
type Window = {
    /** Zero when the page shows the whole archive rather than a window. */
    days: number;
    minScore: number;
    since: string | null;
};

type Filters = {
    q: string;
    kategori: string;
    sumber: string;
    ide: string;
};

type Day = {
    key: string;
    /** The calendar day the group belongs to: YYYY-MM-DD. */
    date: string;
    /** A morning's choice by the desk, rather than a day of the old archive. */
    edition: boolean;
    count: number;
    items: NewsRow[];
};

type Facet = { key: string; count: number };

type Props = {
    filters: Filters;
    days: Day[];
    categories: Facet[];
    sources: Facet[];
    /** Every story the filters match, not just the ones on this page. */
    total: number;
    /** How many of those nobody has turned into an idea yet. */
    unused: number;
    page: {
        shown: number;
        hasMore: boolean;
        next: string | null;
        prev: string | null;
    };
    window: Window;
};

/** Only what differs from the default rides in the URL. */
const DEFAULTS: Filters = {
    q: '',
    kategori: 'semua',
    sumber: 'semua',
    ide: 'semua',
};

/** How long to wait after the last keystroke before asking the server. */
const TYPING = 300;

const figure = new Intl.NumberFormat('id-ID');

/**
 * The stories the calendar feeds on. Each morning's edition comes first, as
 * one block under the morning it was chosen for: a few stories, each with its
 * publisher's picture and a summary of what it means for a taxpayer. Under the
 * editions sits the old sheet's archive, a day at a time and kept compact,
 * because it is there to be searched rather than read.
 *
 * A press on "Jadikan ide" moves a story onto the idea backlog and the row
 * remembers it. The archive reads fifty at a time, with a search across what
 * a story said, what it was about and who ran it, the five categories as
 * chips that show what switching to one would find, and the sources with
 * volume by name.
 */
export default function ContentNewsPage({
    filters,
    days,
    categories,
    sources,
    total,
    unused,
    page,
    window: feed,
}: Props) {
    const [savingId, setSavingId] = useState<number | null>(null);

    /** The one control that types faster than the server can answer. */
    const [query, setQuery] = useState(filters.q);
    const typing = useRef<ReturnType<typeof setTimeout> | null>(null);

    const today = toIso(TODAY);

    const go = (next: Partial<Filters>) => {
        const asked = { ...filters, q: query, ...next };

        router.get(
            newsIndex.url({
                query: Object.fromEntries(
                    Object.entries(asked).filter(
                        ([key, value]) =>
                            value !== DEFAULTS[key as keyof Filters],
                    ),
                ),
            }),
            {},
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const search = (value: string) => {
        setQuery(value);

        if (typing.current) {
            clearTimeout(typing.current);
        }

        typing.current = setTimeout(() => go({ q: value }), TYPING);
    };

    const narrowed =
        filters.q !== '' ||
        filters.kategori !== 'semua' ||
        filters.sumber !== 'semua' ||
        filters.ide !== 'semua';

    const save = (item: NewsRow) =>
        router.post(
            saveIdea(item.id).url,
            {},
            {
                preserveScroll: true,
                onStart: () => setSavingId(item.id),
                onFinish: () => setSavingId(null),
            },
        );

    return (
        <>
            <Head title="Berita Terbaru" />

            <div className="animate-settle flex flex-1 flex-col gap-5 p-4 sm:p-6">
                <header>
                    <h1 className="text-2xl font-extrabold tracking-[-0.03em] sm:text-[1.5625rem]">
                        Berita Terbaru
                    </h1>
                    {/* What the page is, when it changes, and how much of it
                        is still unused: the three things a morning visit
                        wants to know before reading a single headline. */}
                    <p className="mt-1 text-sm text-muted-foreground">
                        Berita pajak yang layak jadi konten, dipilih setiap pagi
                        pukul 06.00 WITA.{' '}
                        <span className="whitespace-nowrap">
                            <span
                                className="font-bold text-foreground"
                                data-numeric
                            >
                                {figure.format(total)}
                            </span>{' '}
                            berita
                            {feed.days > 0
                                ? ` dari ${feed.days} hari terakhir`
                                : ''}
                        </span>
                        {/* Only once some have been used: while the two
                            figures are equal, printing both says the same
                            thing twice. */}
                        {unused > 0 && unused < total ? (
                            <span className="whitespace-nowrap">
                                ,{' '}
                                <span data-numeric>
                                    {figure.format(unused)}
                                </span>{' '}
                                belum jadi ide
                            </span>
                        ) : null}
                        .
                    </p>
                </header>

                <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative min-w-0 flex-1 sm:max-w-80">
                            <Search
                                className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                                strokeWidth={2}
                                aria-hidden
                            />
                            <Input
                                value={query}
                                onChange={(event) => search(event.target.value)}
                                placeholder="Cari judul, ringkasan, sumber…"
                                className="pl-9"
                                aria-label="Cari berita"
                            />
                        </div>

                        <Select
                            value={filters.sumber}
                            onValueChange={(value) => go({ sumber: value })}
                        >
                            <SelectTrigger className="h-auto w-auto min-w-44 gap-2 rounded-md border-border bg-card px-3 py-2 text-[0.8438rem] font-bold shadow-lift">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="semua">
                                    Semua sumber
                                </SelectItem>
                                {sources.map((source) => (
                                    <SelectItem
                                        key={source.key}
                                        value={source.key}
                                    >
                                        {source.key} ({source.count})
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>

                        {/* The page's own job, as a filter: what is left to use. */}
                        <button
                            type="button"
                            aria-pressed={filters.ide === 'belum'}
                            onClick={() =>
                                go({
                                    ide:
                                        filters.ide === 'belum'
                                            ? 'semua'
                                            : 'belum',
                                })
                            }
                            className={cn(
                                'rounded-md border px-3 py-2 text-[0.8438rem] font-bold transition-colors',
                                filters.ide === 'belum'
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-card text-secondary-foreground shadow-lift hover:border-primary/35 hover:text-primary-deep',
                            )}
                        >
                            Belum jadi ide
                        </button>

                        {narrowed ? (
                            <button
                                type="button"
                                onClick={() => {
                                    setQuery('');
                                    go({ ...DEFAULTS });
                                }}
                                className="rounded-md bg-primary-soft px-3 py-2 text-[0.8438rem] font-bold text-primary-deep transition-colors hover:bg-accent"
                            >
                                Bersihkan filter
                            </button>
                        ) : null}
                    </div>

                    {/* Each chip carries what choosing it would find, counted
                        past its own filter, so the row doubles as a reading
                        of what the archive is made of. */}
                    {categories.length > 0 ? (
                        <div className="flex flex-wrap items-center gap-2">
                            <CountChip
                                label="Semua kategori"
                                count={categories.reduce(
                                    (sum, item) => sum + item.count,
                                    0,
                                )}
                                active={filters.kategori === 'semua'}
                                onClick={() => go({ kategori: 'semua' })}
                            />
                            {categories.map((category) => (
                                <CountChip
                                    key={category.key}
                                    label={category.key}
                                    count={category.count}
                                    active={filters.kategori === category.key}
                                    onClick={() =>
                                        go({ kategori: category.key })
                                    }
                                />
                            ))}
                        </div>
                    ) : null}
                </div>

                {days.length === 0 ? (
                    <Empty narrowed={narrowed} feed={feed} />
                ) : (
                    <section className="flex min-w-0 flex-col gap-7 rounded-xl border border-border bg-card px-4 pt-4 pb-2 shadow-lift sm:px-6 sm:pt-5">
                        {days.map((day) => (
                            <section
                                key={day.key}
                                aria-labelledby={`hari-${day.key}`}
                            >
                                <DayHeading
                                    id={`hari-${day.key}`}
                                    day={day}
                                    today={day.date === today}
                                />

                                <ul className="flex flex-col">
                                    {day.items.map((item) =>
                                        day.edition ? (
                                            <Story
                                                key={item.id}
                                                item={item}
                                                saving={savingId === item.id}
                                                onSave={() => save(item)}
                                            />
                                        ) : (
                                            <ArchivedStory
                                                key={item.id}
                                                item={item}
                                                saving={savingId === item.id}
                                                onSave={() => save(item)}
                                            />
                                        ),
                                    )}
                                </ul>
                            </section>
                        ))}
                    </section>
                )}

                {page.prev || page.hasMore ? (
                    <div className="flex items-center justify-between gap-3 text-xs">
                        <p className="text-muted-foreground">
                            Menampilkan{' '}
                            <span
                                className="font-bold text-foreground"
                                data-numeric
                            >
                                {figure.format(page.shown)}
                            </span>{' '}
                            dari{' '}
                            <span data-numeric>{figure.format(total)}</span>{' '}
                            berita
                        </p>
                        <div className="flex items-center gap-2">
                            <Step href={page.prev}>Lebih baru</Step>
                            <Step href={page.next}>Lebih lama</Step>
                        </div>
                    </div>
                ) : null}
            </div>
        </>
    );
}

/**
 * The rule a group hangs from: the day, what kind of group it is, and how
 * many stories it holds at the far end of the line.
 */
function DayHeading({
    id,
    day,
    today,
}: {
    id: string;
    day: Day;
    today: boolean;
}) {
    return (
        <h2
            id={id}
            className="flex items-center gap-2.5 text-[0.6875rem] font-bold tracking-[0.08em] text-muted-foreground uppercase"
        >
            <span className={cn(today && 'text-primary-deep')}>
                {dayLabel(day.date)}
            </span>
            {day.edition ? (
                <span
                    className={cn(
                        'rounded-full px-2 py-px text-[0.6875rem] font-extrabold tracking-[0.04em]',
                        today
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-primary-soft text-primary-deep',
                    )}
                >
                    {today ? 'Pilihan pagi ini' : 'Pilihan pagi'}
                </span>
            ) : today ? (
                <span className="rounded-full bg-primary px-2 py-px text-[0.6875rem] font-extrabold tracking-[0.04em] text-primary-foreground">
                    Hari ini
                </span>
            ) : null}
            <span className="h-px flex-1 bg-border" aria-hidden />
            <span className="tracking-[0.04em] normal-case" data-numeric>
                {day.count} berita
            </span>
        </h2>
    );
}

type RowProps = {
    item: NewsRow;
    saving: boolean;
    onSave: () => void;
};

/**
 * One story of a morning's edition: picture, who ran it, the headline, and
 * the summary, which is what the team actually decides on, so it gets the
 * reading colour. Three lines of it show by default, enough to judge whether
 * to read on, and the rest opens in place.
 *
 * The picture holds its column whether or not there is one, so every headline
 * in an edition starts on the same edge. On a phone it moves beside the
 * headline and the summary takes the full width under both.
 */
function Story({ item, saving, onSave }: RowProps) {
    return (
        <li className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5 border-b border-border py-4 [grid-template-areas:'meta_action'_'title_cover'_'body_body'] last:border-b-0 sm:grid-cols-[9rem_minmax(0,1fr)_auto] sm:gap-x-5 sm:[grid-template-areas:'cover_meta_action'_'cover_title_action'_'cover_body_action']">
            <Cover
                image={item.image}
                className="w-24 self-start [grid-area:cover] sm:w-36"
            />

            <Meta item={item} />

            <h3 className="text-base leading-snug font-bold tracking-[-0.01em] [grid-area:title]">
                <Headline item={item} />
            </h3>

            {item.summary ? <Summary text={item.summary} /> : null}

            <div className="self-start justify-self-end [grid-area:action]">
                <SaveIdea item={item} saving={saving} onSave={onSave} />
            </div>
        </li>
    );
}

/**
 * A summary held to three lines, with a way to the rest when there is a rest.
 * Whether it overflows is measured rather than guessed from its length: the
 * same sentence is three lines on a desk and six on a phone.
 */
function Summary({ text }: { text: string }) {
    const [open, setOpen] = useState(false);
    const [clipped, setClipped] = useState(false);
    const body = useRef<HTMLParagraphElement>(null);

    useLayoutEffect(() => {
        const node = body.current;

        if (!node || open) {
            return;
        }

        const measure = () =>
            setClipped(node.scrollHeight > node.clientHeight + 1);

        measure();

        const observer = new ResizeObserver(measure);
        observer.observe(node);

        return () => observer.disconnect();
    }, [open, text]);

    return (
        <div className="[grid-area:body]">
            {/* The measure sits on the paragraph, so 75ch is counted in
                the summary's own letters rather than the row's larger ones. */}
            <p
                ref={body}
                className={cn(
                    'max-w-[75ch] text-[0.8438rem] leading-relaxed text-secondary-foreground',
                    !open && 'line-clamp-3',
                )}
            >
                {text}
            </p>
            {clipped || open ? (
                <button
                    type="button"
                    onClick={() => setOpen((was) => !was)}
                    aria-expanded={open}
                    className="mt-1 text-xs font-bold text-primary-deep underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current"
                >
                    {open ? 'Ringkas' : 'Selengkapnya'}
                </button>
            ) : null}
        </div>
    );
}

/**
 * A story from the old sheet's archive: no picture, at most a short summary,
 * and a tighter row, because the archive is searched far more than it is read.
 */
function ArchivedStory({ item, saving, onSave }: RowProps) {
    return (
        <li className="flex items-start gap-3 border-b border-border py-3 last:border-b-0">
            <div className="min-w-0 flex-1">
                <Meta item={item} />
                <p className="mt-1 text-[0.8438rem] leading-snug font-bold">
                    <Headline item={item} />
                </p>
                {item.summary ? (
                    <p className="mt-1 line-clamp-2 max-w-[75ch] text-xs leading-relaxed text-muted-foreground">
                        {item.summary}
                    </p>
                ) : null}
            </div>

            <div className="shrink-0">
                <SaveIdea item={item} saving={saving} onSave={onSave} />
            </div>
        </li>
    );
}

/**
 * Who ran it, then what kind of story it is. The score is stored but not
 * shown: everything here is a 9 or a 10, so printing it would say nothing.
 */
function Meta({ item }: { item: NewsRow }) {
    return (
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 [grid-area:meta]">
            <span className="max-w-full truncate rounded-full bg-neutral-soft px-2 py-0.5 text-[0.6875rem] font-bold text-secondary-foreground">
                {item.source}
            </span>
            {item.category ? (
                <span className="text-[0.6875rem] font-bold tracking-[0.04em] text-primary-deep uppercase">
                    {item.category}
                </span>
            ) : null}
        </p>
    );
}

function Headline({ item }: { item: NewsRow }) {
    if (!item.url) {
        return <>{item.title}</>;
    }

    return (
        <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-transparent underline-offset-4 transition-colors hover:text-primary-deep hover:decoration-current"
        >
            {item.title}
            <ExternalLink
                className="ml-1 inline size-3 align-baseline text-muted-foreground"
                strokeWidth={2}
                aria-hidden
            />
        </a>
    );
}

/**
 * The publisher's own cover, shown the way a link preview would be. Their
 * server, not ours: no referrer, so sites that refuse hotlinks still answer.
 * A missing or broken picture leaves a quiet plate of the same size rather
 * than a gap, so the headlines beside it stay aligned.
 */
function Cover({
    image,
    className,
}: {
    image: string | null;
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    return (
        <div
            className={cn(
                'aspect-[16/10] overflow-hidden rounded-md bg-neutral-soft',
                className,
            )}
        >
            {image && !failed ? (
                <img
                    src={image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                    className="size-full object-cover"
                />
            ) : (
                <span className="grid size-full place-items-center text-muted-foreground/60">
                    <Newspaper
                        className="size-5"
                        strokeWidth={1.75}
                        aria-hidden
                    />
                </span>
            )}
        </div>
    );
}

/**
 * The row's one action, kept quiet: on a list of twelve it repeats twelve
 * times, so it reads as a tool beside the story rather than a call to press.
 * Once used it turns into a link to where the idea went.
 */
function SaveIdea({ item, saving, onSave }: RowProps) {
    const can = usePermissions();

    if (!item.ideaId && !can('content')) {
        return null;
    }

    if (item.ideaId) {
        return (
            <Link
                href={ideasIndex()}
                aria-label="Sudah jadi ide, buka Ide Konten"
                className="inline-flex items-center gap-1.5 rounded-md bg-primary-soft px-2.5 py-1.5 text-xs font-bold text-primary-deep transition-colors hover:bg-accent"
            >
                <Check className="size-3.5" strokeWidth={2.5} aria-hidden />
                <span className="hidden sm:inline">Sudah jadi ide</span>
            </Link>
        );
    }

    return (
        <button
            type="button"
            onClick={onSave}
            disabled={saving}
            aria-label={`Jadikan ide: ${item.title}`}
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-bold text-secondary-foreground transition-colors hover:bg-primary-soft hover:text-primary-deep disabled:opacity-60"
        >
            <Lightbulb className="size-3.5" strokeWidth={2} aria-hidden />
            <span className="hidden sm:inline">
                {saving ? 'Menyimpan…' : 'Jadikan ide'}
            </span>
        </button>
    );
}

function Step({
    href,
    children,
}: {
    href: string | null;
    children: React.ReactNode;
}) {
    if (!href) {
        return (
            <span className="rounded-md border border-border px-3 py-1.5 font-bold text-muted-foreground/50">
                {children}
            </span>
        );
    }

    return (
        <Link
            href={href}
            preserveScroll
            className="rounded-md border border-border bg-card px-3 py-1.5 font-bold text-secondary-foreground transition-colors hover:border-primary/35 hover:text-primary-deep"
        >
            {children}
        </Link>
    );
}

/**
 * Nothing to show, and the two reasons are not the same reason: a filter that
 * matched nothing is the reader's own doing and is undone in one press, while
 * an empty feed is a morning run that has not happened.
 */
function Empty({ narrowed, feed }: { narrowed: boolean; feed: Window }) {
    return (
        <section className="min-w-0 rounded-xl border border-border bg-card shadow-lift">
            <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
                <span className="grid size-11 place-items-center rounded-lg bg-primary-soft text-primary-deep">
                    {narrowed ? (
                        <SlidersHorizontal
                            className="size-5"
                            strokeWidth={1.75}
                            aria-hidden
                        />
                    ) : (
                        <Newspaper
                            className="size-5"
                            strokeWidth={1.75}
                            aria-hidden
                        />
                    )}
                </span>
                <p className="text-sm font-bold">
                    {narrowed
                        ? 'Tidak ada berita yang cocok'
                        : 'Belum ada berita'}
                </p>
                <p className="max-w-[42ch] text-xs leading-relaxed text-balance text-muted-foreground">
                    {narrowed ? (
                        'Longgarkan salah satu filter, atau bersihkan semuanya.'
                    ) : (
                        <>
                            {feed.since
                                ? `Tidak ada yang lolos saringan sejak ${dayLabel(feed.since)}.`
                                : 'Belum ada berita yang tersimpan.'}{' '}
                            Berita pagi disusun otomatis pukul 06.00 WITA, atau
                            jalankan{' '}
                            <code className="rounded bg-neutral-soft px-1 py-px font-mono text-[0.6875rem]">
                                php artisan news:collect
                            </code>
                            .
                        </>
                    )}
                </p>
            </div>
        </section>
    );
}

ContentNewsPage.layout = {
    breadcrumbs: [
        { title: 'Konten', href: contentIndex() },
        { title: 'Berita Terbaru', href: newsIndex() },
    ],
};
