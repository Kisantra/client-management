import {
    ArrowUpRight,
    CalendarDays,
    CheckCheck,
    ListChecks,
} from 'lucide-react';
import { useState } from 'react';
import { RecoveryAction, RevisitForm } from '@/components/leads/recovery-form';
import type { RecoveryFormProps } from '@/components/leads/recovery-form';
import { date, Source } from '@/components/report/detail-ledger';
import type { Row } from '@/components/report/detail-ledger';
import { revisitTiming } from '@/components/report/loss-comparison';
import { RecoveryBatch } from '@/components/report/recovery-batch';
import { amount } from '@/components/report/report-trend';
import { Checkbox } from '@/components/ui/checkbox';
import { usePermissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { show } from '@/routes/leads';

export function RecoveryLedger({
    rows,
    today,
    rankStart,
    refreshed,
}: RecoveryFormProps & { rows: Row[]; rankStart?: number }) {
    const can = usePermissions();
    const manage = can('leads');
    const canBatch = manage && rankStart !== undefined;
    const [selection, setSelection] = useState<number[] | null>(null);
    const selecting = canBatch && selection !== null;
    const [editing, setEditing] = useState<number | null>(null);
    const columns = cn(
        'gap-x-3 px-4 sm:px-6 md:items-center',
        manage && !selecting
            ? 'md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_7.5rem_7rem_8rem]'
            : 'md:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)_8rem_8rem]',
    );

    return (
        <>
            {selecting && (
                <RecoveryBatch
                    rows={rows}
                    today={today}
                    selected={selection}
                    select={setSelection}
                    refreshed={refreshed}
                />
            )}
            <div
                className={cn(
                    columns,
                    'border-b bg-neutral-soft text-[0.6875rem] font-bold tracking-[0.06em] text-secondary-foreground uppercase md:grid',
                    !selecting && 'sticky top-0 z-10',
                    canBatch && !selecting
                        ? 'flex justify-end py-1 max-md:items-center max-md:justify-between'
                        : 'hidden py-2.5',
                )}
            >
                <span>Perusahaan</span>
                <span className="max-md:hidden">Channel / PJ</span>
                <span className="text-right max-md:hidden">
                    Kontak terakhir
                </span>
                <span className="text-right max-md:hidden">
                    {rankStart !== undefined ? 'Prioritas' : 'Hubungi lagi'}
                </span>
                {canBatch && !selecting && (
                    <button
                        type="button"
                        onClick={() => setSelection([])}
                        disabled={editing !== null}
                        className="inline-flex min-h-9 items-center justify-center gap-1.5 justify-self-end rounded-md px-2 text-xs font-bold tracking-normal text-primary-deep normal-case hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-50"
                    >
                        <ListChecks className="size-4" aria-hidden /> Jadwal
                        massal
                    </button>
                )}
            </div>
            <ul className="divide-y divide-border">
                {rows.map((row, index) => {
                    const editingRow = editing === row.id;
                    const when = row.revisitOn;
                    const active = row.priority === 'aktif';
                    const contacted = row.priority === 'dihubungi';
                    const action = active
                        ? 'Jadwalkan'
                        : when
                          ? 'Ubah jadwal'
                          : 'Atur jadwal';

                    return (
                        <li
                            key={row.id}
                            className={cn(
                                selecting &&
                                    selection.includes(row.id) &&
                                    'bg-primary-soft',
                            )}
                        >
                            <div
                                className={cn(
                                    columns,
                                    'grid grid-cols-[minmax(0,1fr)_7.25rem] gap-y-2 py-3 text-[0.8438rem] wrap-anywhere tabular-nums',
                                )}
                            >
                                <div className="min-w-0 md:contents">
                                    <div className="flex items-baseline gap-2">
                                        {selecting ? (
                                            <Checkbox
                                                className="relative size-5 translate-y-1 scroll-mt-28 after:absolute after:-inset-2 md:scroll-mt-16"
                                                aria-label={'Pilih ' + row.name}
                                                checked={selection.includes(
                                                    row.id,
                                                )}
                                                onCheckedChange={(checked) =>
                                                    setSelection(
                                                        checked
                                                            ? [
                                                                  ...selection,
                                                                  row.id,
                                                              ]
                                                            : selection.filter(
                                                                  (id) =>
                                                                      id !==
                                                                      row.id,
                                                              ),
                                                    )
                                                }
                                            />
                                        ) : (
                                            rankStart !== undefined && (
                                                <span className="shrink-0 text-xs font-semibold text-muted-foreground">
                                                    {rankStart + index + 1}.
                                                </span>
                                            )
                                        )}
                                        <div className="min-w-0">
                                            {can('leads', 'view') ? (
                                                <a
                                                    href={show.url(row.id)}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex max-w-full items-start gap-1 font-bold text-primary-deep underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                                                >
                                                    <span className="min-w-0">
                                                        {row.name}
                                                    </span>
                                                    <ArrowUpRight
                                                        className="mt-0.5 size-3.5 shrink-0"
                                                        aria-hidden
                                                    />
                                                    <span className="sr-only">
                                                        Buka detail di tab baru
                                                    </span>
                                                </a>
                                            ) : (
                                                <strong>{row.name}</strong>
                                            )}
                                            <span className="mt-0.5 block text-xs text-muted-foreground">
                                                {row.service &&
                                                    row.service + ' · '}
                                                <span
                                                    className="whitespace-nowrap"
                                                    title={amount(
                                                        row.value ?? 0,
                                                        true,
                                                    )}
                                                >
                                                    Est.{' '}
                                                    {amount(row.value ?? 0)}
                                                </span>
                                            </span>
                                        </div>
                                    </div>
                                    <Source row={row} />
                                </div>
                                <div className="text-right md:contents">
                                    <div className="text-xs md:text-[0.8438rem]">
                                        {active ? (
                                            <>
                                                <strong className="block text-primary-deep">
                                                    Kembali aktif
                                                </strong>
                                                <span className="block text-xs text-muted-foreground">
                                                    Tanpa follow-up
                                                </span>
                                            </>
                                        ) : contacted ? (
                                            <>
                                                <strong className="block">
                                                    Dihubungi
                                                </strong>
                                                <span className="block text-xs text-muted-foreground">
                                                    Belum aktif
                                                </span>
                                            </>
                                        ) : (
                                            <>
                                                <strong
                                                    className={cn(
                                                        'block',
                                                        when &&
                                                            when <= today &&
                                                            'text-primary-deep',
                                                        row.priority &&
                                                            when &&
                                                            when < today &&
                                                            'text-destructive',
                                                    )}
                                                >
                                                    {revisitTiming(
                                                        when ?? null,
                                                        today,
                                                    )}
                                                </strong>
                                                {when ? (
                                                    <span className="block text-xs text-muted-foreground">
                                                        {date(when)}
                                                    </span>
                                                ) : (
                                                    row.priority &&
                                                    row.closed && (
                                                        <span className="block text-xs text-muted-foreground">
                                                            Ditutup{' '}
                                                            {date(row.closed)}
                                                        </span>
                                                    )
                                                )}
                                            </>
                                        )}
                                    </div>
                                    <div className="mt-1.5 text-xs md:col-start-3 md:row-start-1 md:mt-0 md:text-[0.8438rem]">
                                        <span className="block text-muted-foreground md:sr-only">
                                            Kontak terakhir{' '}
                                        </span>
                                        {row.lastContact
                                            ? date(row.lastContact)
                                            : '—'}
                                    </div>
                                </div>
                                {manage && !selecting && (
                                    <div className="flex flex-wrap items-center justify-end gap-x-3 max-md:col-span-2 md:flex-col md:items-end">
                                        {active ? null : row.contactVia ? (
                                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                                <CheckCheck
                                                    className="size-4"
                                                    aria-hidden
                                                />
                                                {row.contactVia} tercatat
                                            </span>
                                        ) : (
                                            row.eventId && (
                                                <RecoveryAction
                                                    row={row}
                                                    today={today}
                                                    onResult={refreshed}
                                                />
                                            )
                                        )}
                                        <button
                                            type="button"
                                            aria-expanded={editingRow}
                                            aria-controls={
                                                editingRow
                                                    ? 'jadwal-' + row.id
                                                    : undefined
                                            }
                                            aria-label={action + ' ' + row.name}
                                            className="inline-flex min-h-9 items-center justify-center gap-1.5 justify-self-end rounded-lg px-2 text-xs font-semibold text-primary-deep hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-primary md:min-h-8"
                                            onClick={() =>
                                                setEditing(
                                                    editingRow ? null : row.id,
                                                )
                                            }
                                        >
                                            <CalendarDays
                                                className="size-4"
                                                aria-hidden
                                            />
                                            {action}
                                        </button>
                                    </div>
                                )}
                            </div>
                            {manage && editingRow && (
                                <RevisitForm
                                    row={row}
                                    today={today}
                                    refreshed={refreshed}
                                    cancel={() => setEditing(null)}
                                />
                            )}
                        </li>
                    );
                })}
            </ul>
        </>
    );
}
