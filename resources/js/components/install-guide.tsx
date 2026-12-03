import { usePage } from '@inertiajs/react';
import {
    AppWindow,
    ChevronRight,
    CircleCheck,
    Download,
    EllipsisVertical,
    Menu,
    RefreshCw,
    Share,
    Smartphone,
    SquarePlus,
    Wifi,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from '@/components/ui/sidebar';
import {
    useDevice,
    useInstalled,
    useInstallGuide,
    useInstallOffer,
} from '@/lib/install';
import type { Device } from '@/lib/install';
import { cn } from '@/lib/utils';
import { qr as installQr } from '@/routes/install';
import type { SharedProps } from '@/types';

type Platform = 'android' | 'ios';

/**
 * The row above the profile that opens the install guide. A plain row in the
 * rail's own vocabulary, not a promotion: the rail stays quiet, and the row
 * is simply one more place to go. In the installed app it has nothing left
 * to offer, so it is not drawn there.
 */
export function InstallGuideRow() {
    const installed = useInstalled();
    const [, setOpen] = useInstallGuide();

    if (installed) {
        return null;
    }

    return (
        <SidebarMenu>
            <SidebarMenuItem>
                <SidebarMenuButton
                    onClick={() => setOpen(true)}
                    tooltip={{ children: 'Pasang di HP' }}
                    className="h-9 text-[0.8438rem] font-medium hover:bg-neutral-soft hover:text-foreground active:bg-neutral-soft"
                >
                    <Smartphone strokeWidth={1.75} />
                    <span>Pasang di HP</span>
                </SidebarMenuButton>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}

/**
 * How to put the app on a phone, in one dialog.
 *
 * It answers in the order a reader asks: can this device install it right
 * now (and if so, the button); otherwise the three steps for their own
 * platform, opened on that platform's tab; and on a laptop, a QR code to
 * carry the address to the phone. What changes once it is installed closes
 * it, in a line rather than a section.
 */
export function InstallGuide() {
    const [open, setOpen] = useInstallGuide();

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            {open ? <Guide /> : null}
        </Dialog>
    );
}

function Guide() {
    const { shortName } = usePage<SharedProps>().props;
    const device = useDevice();
    const [chosen, setChosen] = useState<Platform | null>(null);
    const platform: Platform = chosen ?? (device === 'ios' ? 'ios' : 'android');
    const laptop = device === 'desktop';
    const host = window.location.host;

    return (
        <DialogContent
            className={cn(
                // The dialog pads itself at sm; this one is drawn in bands.
                'gap-0 p-0 sm:max-w-lg sm:p-0',
                laptop && 'sm:max-w-[42rem]',
            )}
        >
            <header className="flex items-center gap-4 px-5 pt-5 pr-12 pb-4 sm:px-6 sm:pt-6">
                <img
                    src="/icons/icon-192.png"
                    alt=""
                    className="size-12 shrink-0 rounded-[11px] shadow-teal"
                />
                <div className="min-w-0">
                    <DialogTitle className="text-lg leading-tight font-extrabold tracking-[-0.02em]">
                        Pasang {shortName} di HP
                    </DialogTitle>
                    <DialogDescription className="mt-1 text-[0.8438rem] leading-snug">
                        Buka dari layar utama seperti aplikasi biasa, tanpa Play
                        Store atau App Store.
                    </DialogDescription>
                </div>
            </header>

            <Status device={device} shortName={shortName} />

            <div
                className={cn(
                    'grid gap-6 border-t border-border px-5 py-5 sm:px-6',
                    laptop && 'sm:grid-cols-[minmax(0,1fr)_11rem]',
                )}
            >
                <div className="min-w-0">
                    <PlatformSwitch value={platform} onChange={setChosen} />

                    {platform === 'android' ? (
                        <Steps
                            steps={[
                                {
                                    body: (
                                        <>
                                            Buka <strong>{host}</strong> di{' '}
                                            <strong>Chrome</strong>, lalu masuk.
                                        </>
                                    ),
                                },
                                {
                                    body: (
                                        <>
                                            Ketuk{' '}
                                            <Key
                                                icon={EllipsisVertical}
                                                label="Menu"
                                            />
                                            , lalu{' '}
                                            <strong>Instal aplikasi</strong>.
                                        </>
                                    ),
                                    aside: 'Di sebagian HP tulisannya Tambahkan ke layar utama.',
                                },
                                {
                                    body: (
                                        <>
                                            Ketuk <strong>Instal</strong>. Ikon{' '}
                                            {shortName} muncul di layar utama.
                                        </>
                                    ),
                                },
                            ]}
                        />
                    ) : (
                        <Steps
                            steps={[
                                {
                                    body: (
                                        <>
                                            Buka <strong>{host}</strong> di{' '}
                                            <strong>Safari</strong>, lalu masuk.
                                        </>
                                    ),
                                },
                                {
                                    body: (
                                        <>
                                            Ketuk{' '}
                                            <Key icon={Share} label="Bagikan" />
                                            , lalu{' '}
                                            <Key
                                                icon={SquarePlus}
                                                label="Tambah ke Layar Utama"
                                            />
                                            .
                                        </>
                                    ),
                                    aside: 'Di iPad, tombol Bagikan ada di kanan atas.',
                                },
                                {
                                    body: (
                                        <>
                                            Ketuk <strong>Tambah</strong>, lalu
                                            buka {shortName} dari layar utama
                                            dan masuk sekali lagi.
                                        </>
                                    ),
                                    aside: 'Aplikasi yang terpasang punya sesi login sendiri, terpisah dari Safari.',
                                },
                            ]}
                        />
                    )}

                    {platform === 'android' ? (
                        <p className="mt-4 text-xs leading-loose text-muted-foreground">
                            Samsung Internet:{' '}
                            <Key icon={Menu} label="Menu" small /> <Then />{' '}
                            <strong className="font-bold text-secondary-foreground">
                                Tambahkan halaman ke
                            </strong>{' '}
                            <Then />{' '}
                            <strong className="font-bold whitespace-nowrap text-secondary-foreground">
                                Layar utama
                            </strong>
                        </p>
                    ) : null}
                </div>

                {laptop ? (
                    <aside className="flex flex-col items-center gap-2.5 rounded-xl bg-neutral-soft p-4 text-center sm:self-start">
                        <img
                            src={installQr.url()}
                            alt={`Kode QR untuk membuka ${host} di HP`}
                            width={136}
                            height={136}
                            className="rounded-lg bg-white p-2"
                        />
                        <p className="text-xs leading-snug font-bold">
                            Belum di HP?
                        </p>
                        <p className="text-xs leading-snug text-muted-foreground">
                            Pindai dengan kamera HP untuk membuka aplikasi ini
                            di sana.
                        </p>
                    </aside>
                ) : null}
            </div>

            <footer className="flex flex-wrap gap-x-5 gap-y-2 rounded-b-lg border-t border-border bg-neutral-soft/60 px-5 py-3.5 sm:px-6">
                <Fact icon={AppWindow}>Layar penuh, tanpa bilah browser</Fact>
                <Fact icon={RefreshCw}>Selalu versi terbaru</Fact>
                <Fact icon={Wifi}>Tetap butuh internet</Fact>
            </footer>
        </DialogContent>
    );
}

/**
 * What this device can do right now, said once at the top: already in the
 * installed app, or installable at a press. When neither applies the steps
 * are the answer, and nothing is drawn here.
 */
function Status({
    device,
    shortName,
}: {
    device: Device | null;
    shortName: string;
}) {
    const installed = useInstalled();
    const { available, install } = useInstallOffer();
    const [done, setDone] = useState(false);

    if (installed || done) {
        return (
            <p className="mx-5 mb-5 flex items-center gap-2.5 rounded-lg bg-primary-soft px-3.5 py-3 text-[0.8438rem] font-semibold text-primary-deep sm:mx-6">
                <CircleCheck
                    className="size-4 shrink-0"
                    strokeWidth={2}
                    aria-hidden
                />
                {installed
                    ? `Sudah terpasang. Kamu sedang membuka ${shortName} dari layar utama.`
                    : `Terpasang. Buka ${shortName} dari layar utama.`}
            </p>
        );
    }

    if (!available) {
        return null;
    }

    return (
        <div className="mx-5 mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-primary-soft px-3.5 py-3 sm:mx-6">
            <p className="text-[0.8438rem] leading-snug font-semibold text-primary-deep">
                Browser ini bisa memasang langsung.
            </p>
            <Button
                size="sm"
                className="shadow-teal"
                onClick={async () => setDone(await install())}
            >
                <Download strokeWidth={2} aria-hidden />
                {device === 'desktop'
                    ? 'Pasang di komputer ini'
                    : 'Pasang sekarang'}
            </Button>
        </div>
    );
}

/** Android or iPhone, as two halves of one control filling the column. */
function PlatformSwitch({
    value,
    onChange,
}: {
    value: Platform;
    onChange: (platform: Platform) => void;
}) {
    const options: { key: Platform; label: string }[] = [
        { key: 'android', label: 'Android' },
        { key: 'ios', label: 'iPhone & iPad' },
    ];

    return (
        <div
            role="group"
            aria-label="Pilih jenis HP"
            className="grid grid-cols-2 gap-0.5 rounded-md bg-neutral-soft p-0.5"
        >
            {options.map((option) => (
                <button
                    key={option.key}
                    type="button"
                    aria-pressed={value === option.key}
                    onClick={() => onChange(option.key)}
                    className={cn(
                        'rounded-sm px-3 py-1.5 text-[0.8438rem] font-bold transition-colors',
                        value === option.key
                            ? 'bg-card text-foreground shadow-lift'
                            : 'text-muted-foreground hover:text-foreground',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

type Step = { body: ReactNode; aside?: string };

/**
 * Numbered steps on a thread: the numbers are joined by a hairline, so three
 * short lines read as one sequence rather than three separate notes.
 */
function Steps({ steps }: { steps: Step[] }) {
    return (
        <ol className="mt-5 flex flex-col">
            {steps.map((step, index) => (
                <li
                    key={index}
                    className="relative flex gap-3.5 pb-5 last:pb-0"
                >
                    {index < steps.length - 1 ? (
                        <span
                            className="absolute top-7 bottom-0 left-[0.8125rem] w-px bg-border"
                            aria-hidden
                        />
                    ) : null}
                    <span
                        className="relative grid size-[1.625rem] shrink-0 place-items-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground"
                        data-numeric
                    >
                        {index + 1}
                    </span>
                    <div className="min-w-0 pt-0.5">
                        <p className="text-sm leading-relaxed text-secondary-foreground [&_strong]:font-bold [&_strong]:text-foreground">
                            {step.body}
                        </p>
                        {step.aside ? (
                            <p className="mt-1 text-xs leading-snug text-muted-foreground">
                                {step.aside}
                            </p>
                        ) : null}
                    </div>
                </li>
            ))}
        </ol>
    );
}

/**
 * A control the reader has to find on their own screen, drawn the way it
 * looks there: its icon in a small key, with its name beside it.
 */
function Key({
    icon: Icon,
    label,
    small = false,
}: {
    icon: LucideIcon;
    label: string;
    small?: boolean;
}) {
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-md border border-border bg-card font-bold whitespace-nowrap text-foreground shadow-lift',
                small
                    ? 'px-1.5 py-px align-middle text-xs'
                    : 'px-1.5 py-0.5 align-middle text-[0.8438rem]',
            )}
        >
            <Icon
                className={small ? 'size-3' : 'size-3.5'}
                strokeWidth={2}
                aria-hidden
            />
            {label}
        </span>
    );
}

/** The step between two places in a menu path. */
function Then() {
    return (
        <ChevronRight
            className="inline size-3 align-middle text-muted-foreground"
            strokeWidth={2}
            aria-label="lalu"
        />
    );
}

function Fact({
    icon: Icon,
    children,
}: {
    icon: LucideIcon;
    children: ReactNode;
}) {
    return (
        <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon
                className="size-3.5 shrink-0"
                strokeWidth={1.75}
                aria-hidden
            />
            {children}
        </span>
    );
}
