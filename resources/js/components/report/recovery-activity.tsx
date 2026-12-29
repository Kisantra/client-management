/**
 * Operate · Aktivitas recovery. Distinguish work on due dates from contact results.
 * Inherit the Lembut report's teal share bars, grey comparison ticks and quiet rules.
 * Read punctuality, find missed appointments, then open the evidence for either period.
 * One spread, compliance left and ranked outcomes right. Stack in reading order on phones.
 * Local extension of the report, with its own activity dates and the shared detail sheet.
 */
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { Detail, Inspect } from '@/components/report/detail-sheet';
import { ObservationLegend } from '@/components/report/observation-legend';
import type { Observation } from '@/components/report/observation-legend';
import { sides } from '@/components/report/recovery-comparison';
import type {
    RecoveryGroupRow,
    Side,
} from '@/components/report/recovery-comparison';
import type {
    ActivityOwner,
    ActivityTotals,
} from '@/components/report/recovery-owner-comparison';
import { RecoveryOwners } from '@/components/report/recovery-owners';
import {
    ComparisonMeter,
    nf,
    ReportSection,
    Segmented,
} from '@/components/report/report-section';
import { format } from '@/components/report/report-trend';
import { cn } from '@/lib/utils';

type Counts = ActivityTotals & {
    outcomes: Record<string, number>;
    compliance: Record<string, number>;
};
export type Activity = Record<Side, Counts> & {
    owners: ActivityOwner[];
    outcomes: Record<string, string>;
    compliance: Record<string, string>;
};

export function activityTitle(data: Activity, detail: Detail) {
    const { hasil_kontak, kepatuhan, pj_aktivitas } = detail;

    if (pj_aktivitas && detail.pemulihan === 'peluang') {
        return 'Konversi recovery · PJ awal ' + pj_aktivitas;
    }

    const key = hasil_kontak ?? kepatuhan;

    if (!key) {
        return;
    }

    const labels = hasil_kontak ? data.outcomes : data.compliance;
    const title = hasil_kontak ? 'Hasil kontak' : 'Kepatuhan jadwal';

    return (
        title +
        (Object.hasOwn(labels, key) ? ' · ' + labels[key] : ' recovery') +
        (pj_aktivitas ? ' · ' + pj_aktivitas : '')
    );
}

const focus =
    'rounded-md enabled:hover:bg-primary-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const columns =
    'grid grid-cols-[minmax(0,1fr)_24%_24%] items-center text-right @min-[22rem]/chart:grid-cols-[minmax(0,1fr)_5rem_5.5rem]';
const arrow = <ChevronRight aria-hidden className="size-3.5 shrink-0" />;

function shareLabel(share: number | null) {
    if (share === null) {
        return '';
    }

    return share > 0 && share < 0.01 ? '<0,01%' : format('conversion', share);
}

function ActivityRow({
    name,
    unit,
    late,
    rates,
    current,
    previous,
    onSelect,
}: {
    name: string;
    unit: string;
    late: boolean;
    rates?: Record<Side, number | null>;
    current: [number, number];
    previous: [number, number];
    onSelect: (side: Side) => void;
}) {
    const [now, total] = current;
    const [was, before] = previous;
    const shares = rates ?? {
        current: total ? (100 * now) / total : null,
        previous: before ? (100 * was) / before : null,
    };

    return (
        <li className={cn(columns, 'border-t py-0.5')}>
            {(['current', 'previous'] as const).map((side) => {
                const primary = side === 'current';
                const n = primary ? now : was;
                const pct = shareLabel(shares[side]);

                return (
                    <button
                        key={side}
                        type="button"
                        disabled={!n}
                        aria-haspopup="dialog"
                        aria-label={[
                            name,
                            sides[side],
                            nf.format(n) + ' ' + unit,
                            pct,
                        ]
                            .filter(Boolean)
                            .join(' · ')}
                        onClick={() => onSelect(side)}
                        className={cn(
                            focus,
                            'min-h-12 text-right enabled:hover:underline disabled:text-muted-foreground',
                            primary
                                ? 'col-span-2 grid grid-cols-subgrid items-center text-primary-deep'
                                : 'text-secondary-foreground',
                        )}
                    >
                        {primary && (
                            <span className="min-w-0 py-2 pr-3 text-left font-semibold wrap-anywhere text-foreground @min-[22rem]/chart:text-[0.8438rem]">
                                {name}
                                <ComparisonMeter
                                    className="mt-2"
                                    current={shares.current}
                                    before={shares.previous}
                                />
                            </span>
                        )}
                        <span className="relative flex flex-col items-end justify-center pr-3.5">
                            <strong
                                className={cn(
                                    'text-sm',
                                    primary &&
                                        !!n &&
                                        late &&
                                        'text-destructive',
                                )}
                            >
                                {shares[side] === null ? '—' : nf.format(n)}
                            </strong>
                            {pct && (
                                <span className="text-muted-foreground">
                                    {pct}
                                </span>
                            )}
                            {!!n && (
                                <ChevronRight
                                    aria-hidden
                                    className="absolute right-0 size-3.5"
                                />
                            )}
                        </span>
                    </button>
                );
            })}
        </li>
    );
}

function Breakdown({
    data,
    group,
    inspect,
}: {
    data: Activity;
    group: 'outcomes' | 'compliance';
    inspect: Inspect;
}) {
    const [expanded, setExpanded] = useState(false);
    const schedules = group === 'compliance';
    const unit = schedules ? 'jadwal' : 'upaya';
    const total = schedules ? 'due' : 'attempts';
    const { current, previous } = data;
    const count = current[total];
    const before = previous[total];
    const delta =
        current.rate === null || previous.rate === null
            ? null
            : Math.round((current.rate - previous.rate) * 100) / 100;
    const change =
        schedules && delta !== null
            ? (delta > 0 ? '+' : '') + nf.format(delta) + ' poin'
            : '';
    const open = (side: Side, key = 'semua') =>
        inspect({
            metrik: 'leads',
            ...(schedules ? { kepatuhan: key } : { hasil_kontak: key }),
            geser: side === 'current' ? '0' : '-1',
        });
    const rows = Object.entries(data[group]);
    const visible = schedules
        ? rows
        : rows
              .filter(([key]) => current[group][key] || previous[group][key])
              .sort(
                  ([a], [b]) =>
                      current[group][b] - current[group][a] ||
                      previous[group][b] - previous[group][a],
              );
    const limit = 3;
    const label = schedules ? 'Kepatuhan jadwal' : 'Hasil kontak';
    const describe = (side: Side) =>
        [
            label,
            sides[side],
            nf.format(data[side][total]) + ' ' + unit,
            schedules && data[side].due
                ? format('conversion', data[side].rate) + ' tepat waktu'
                : '',
            side === 'previous' && change,
        ]
            .filter(Boolean)
            .join(' · ');

    if (!count && !before) {
        return (
            <p className="text-xs text-muted-foreground">
                {schedules
                    ? 'Tidak ada jadwal recovery yang jatuh tempo di kedua periode.'
                    : 'Belum ada upaya kontak recovery di kedua periode.'}
            </p>
        );
    }

    return (
        <div className="@container/chart min-w-0 text-xs tabular-nums">
            <h3 className="text-sm font-bold">{label}</h3>
            <div className="mt-1 mb-3 flex flex-wrap items-center justify-between gap-x-3">
                <button
                    type="button"
                    className={cn(
                        focus,
                        'flex min-h-11 flex-wrap items-center gap-x-2 text-left text-primary-deep',
                    )}
                    onClick={() => open('current')}
                    disabled={!count}
                    aria-haspopup="dialog"
                    aria-label={describe('current')}
                >
                    <strong className="text-2xl font-extrabold tracking-tight">
                        {schedules
                            ? format('conversion', current.rate)
                            : nf.format(count)}
                    </strong>
                    <span className="inline-flex items-center gap-1 font-semibold">
                        {schedules
                            ? count
                                ? nf.format(current.compliance.tepat) +
                                  ' dari ' +
                                  nf.format(count) +
                                  ' tepat waktu'
                                : 'Tanpa jadwal jatuh tempo'
                            : 'upaya kontak'}
                        {!!count && arrow}
                    </span>
                </button>
                <button
                    type="button"
                    className={cn(
                        focus,
                        'inline-flex min-h-9 flex-wrap items-center gap-x-1 text-muted-foreground enabled:hover:underline',
                    )}
                    onClick={() => open('previous')}
                    disabled={!before}
                    aria-haspopup="dialog"
                    aria-label={describe('previous')}
                >
                    Sebelumnya{' '}
                    {schedules
                        ? format('conversion', previous.rate)
                        : nf.format(before)}
                    {change && (
                        <strong className="text-secondary-foreground">
                            · {change}
                        </strong>
                    )}
                    {!!before && arrow}
                </button>
            </div>
            <div className={cn(columns, 'pb-1.5 text-muted-foreground')}>
                <span className="text-left">
                    {schedules ? 'Jatuh tempo' : 'Hasil'} · % dari {unit}
                </span>
                <span className="pr-3.5">Kini</span>
                <span className="pr-3.5 @max-[22rem]/chart:hidden">
                    Sebelumnya
                </span>
                <span className="@min-[22rem]/chart:hidden">Sebelum</span>
            </div>
            <ol>
                {visible
                    .slice(0, expanded ? undefined : limit)
                    .map(([key, name]) => (
                        <ActivityRow
                            key={key}
                            name={name}
                            unit={unit}
                            late={schedules && key === 'terlambat'}
                            rates={
                                schedules && key === 'tepat'
                                    ? {
                                          current: current.rate,
                                          previous: previous.rate,
                                      }
                                    : undefined
                            }
                            current={[current[group][key], count]}
                            previous={[previous[group][key], before]}
                            onSelect={(side) => open(side, key)}
                        />
                    ))}
            </ol>
            {visible.length > limit && (
                <button
                    type="button"
                    className={cn(
                        focus,
                        'mt-1 flex min-h-9 items-center gap-1 font-semibold text-primary-deep',
                    )}
                    aria-expanded={expanded}
                    onClick={() => setExpanded(!expanded)}
                >
                    {expanded
                        ? 'Ringkas hasil'
                        : 'Lihat semua ' + visible.length + ' hasil'}
                    <ChevronDown
                        className={cn('size-4', expanded && 'rotate-180')}
                        aria-hidden
                    />
                </button>
            )}
        </div>
    );
}

export function RecoveryActivity({
    data,
    closures,
    initialOwners,
    inspect,
    ...observation
}: Observation & {
    data: Activity;
    closures: RecoveryGroupRow[];
    initialOwners: boolean;
    inspect: Inspect;
}) {
    const [explain, setExplain] = useState(false);
    const [view, setView] = useState<'summary' | 'owners'>(
        initialOwners ? 'owners' : 'summary',
    );
    const hasDue = !!(data.current.due || data.previous.due);
    const hasAttempts = !!(data.current.attempts || data.previous.attempts);

    const empty = !hasDue && !hasAttempts;

    if (empty && !closures.length) {
        return (
            <ReportSection
                title="Aktivitas recovery"
                className="[&>header]:mb-0"
                description="Belum ada upaya kontak atau jadwal jatuh tempo di kedua periode."
            >
                {null}
            </ReportSection>
        );
    }

    return (
        <ReportSection
            title="Aktivitas recovery"
            className="@container break-inside-avoid px-3 sm:px-5 [&>header]:mb-2 [&>header]:gap-1 @max-[30rem]:[&>header]:flex-col @max-[30rem]:[&>header]:items-stretch @min-[30rem]:[&>header]:flex-row @min-[30rem]:[&>header]:items-center"
            action={
                <div className="flex flex-wrap items-center justify-between gap-x-3">
                    <button
                        type="button"
                        aria-expanded={explain}
                        onClick={() => setExplain(!explain)}
                        className={cn(
                            focus,
                            'inline-flex min-h-9 shrink-0 items-center gap-1 text-xs font-semibold text-primary-deep print:hidden',
                        )}
                    >
                        Cara hitung{' '}
                        <ChevronDown
                            className={cn('size-4', explain && 'rotate-180')}
                            aria-hidden
                        />
                    </button>
                    <Segmented
                        label="Tampilan aktivitas recovery"
                        value={view}
                        onChange={setView}
                        options={[
                            { value: 'summary', label: 'Ringkasan' },
                            { value: 'owners', label: 'Per PJ' },
                        ]}
                    />
                </div>
            }
        >
            {explain && (
                <div className="mb-4 grid gap-2 border-y py-3 text-xs leading-relaxed text-secondary-foreground @min-[47rem]:grid-cols-2 @min-[47rem]:gap-6">
                    <p>
                        Kepatuhan dihitung dari jadwal yang jatuh tempo dalam
                        periode ini. Kontak lebih awal atau pada hari jatuh
                        tempo (WITA) terhitung tepat waktu. Jika jadwal diubah
                        sebelum jatuh tempo, hanya jadwal baru yang dihitung.
                    </p>
                    <p>
                        Setiap upaya dihitung pada tanggal kontak, termasuk
                        beberapa upaya pada lead yang sama. Percobaan tanpa
                        jawaban memenuhi jadwal, tetapi tidak menambah jumlah
                        lead yang berhasil dihubungi.
                    </p>
                    {view === 'owners' && (
                        <p className="col-span-full">
                            Jadwal mengikuti PJ saat jadwal dibuat. Respons
                            dihitung dari upaya yang terjawab dibanding semua
                            upaya PJ saat kontak. Konversi mengikuti PJ saat
                            penutupan pertama dalam periode, dengan satu
                            hitungan per lead yang mencapai Deal atau Client
                            Aktif.
                        </p>
                    )}
                </div>
            )}
            {view === 'owners' ? (
                <RecoveryOwners
                    owners={data.owners}
                    closures={closures}
                    inspect={inspect}
                />
            ) : empty ? (
                <p className="pb-3 text-xs text-muted-foreground">
                    Belum ada upaya kontak atau jadwal jatuh tempo. Pilih Per PJ
                    untuk melihat konversi.
                </p>
            ) : (
                <div
                    className={cn(
                        'mb-3 grid gap-4',
                        hasDue &&
                            hasAttempts &&
                            '@min-[47rem]:grid-cols-2 @min-[47rem]:gap-0 @min-[47rem]:[&>*:first-child]:pr-6 @min-[47rem]:[&>*:last-child]:border-l @min-[47rem]:[&>*:last-child]:pl-6',
                    )}
                >
                    <Breakdown
                        group="compliance"
                        data={data}
                        inspect={inspect}
                    />
                    <Breakdown group="outcomes" data={data} inspect={inspect} />
                </div>
            )}
            <ObservationLegend {...observation} basis="Periode" />
        </ReportSection>
    );
}
