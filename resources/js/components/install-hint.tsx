import { Smartphone, X } from 'lucide-react';
import {
    setInstallGuideOpen,
    useDevice,
    useHintDismissed,
    useInstalled,
    useInstallOffer,
} from '@/lib/install';

/**
 * A line on the dashboard, on a phone only, saying the app can live on the
 * home screen. It is the one place a phone reader is sure to pass, and on a
 * phone the rail with the guide's own row is folded away behind a button.
 *
 * It does not appear in the installed app, on a laptop, or again once put
 * away. Where the browser can install at a press, the press is right here.
 */
export function InstallHint() {
    const device = useDevice();
    const installed = useInstalled();
    const [dismissed, dismiss] = useHintDismissed();
    const { available, install } = useInstallOffer();

    if (device === null || device === 'desktop' || installed || dismissed) {
        return null;
    }

    return (
        <section
            aria-label="Pasang aplikasi di HP"
            className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-lift"
        >
            <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary-soft text-primary-deep">
                <Smartphone className="size-4" strokeWidth={1.75} aria-hidden />
            </span>

            <div className="min-w-0 flex-1">
                <p className="text-[0.8438rem] leading-snug font-bold">
                    Pasang aplikasi ini di HP
                </p>
                <p className="text-xs leading-snug text-muted-foreground">
                    Buka dari layar utama, tanpa browser.
                </p>
            </div>

            {available ? (
                <button
                    type="button"
                    onClick={() => install()}
                    className="shrink-0 rounded-md bg-primary px-3 py-2 text-xs font-bold text-primary-foreground shadow-teal transition-colors hover:bg-primary/90"
                >
                    Pasang
                </button>
            ) : (
                <button
                    type="button"
                    onClick={() => setInstallGuideOpen(true)}
                    className="shrink-0 rounded-md bg-primary-soft px-3 py-2 text-xs font-bold text-primary-deep transition-colors hover:bg-accent"
                >
                    Lihat caranya
                </button>
            )}

            <button
                type="button"
                onClick={dismiss}
                aria-label="Tutup"
                className="-mr-1 grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-neutral-soft hover:text-foreground"
            >
                <X className="size-4" strokeWidth={2} aria-hidden />
            </button>
        </section>
    );
}
