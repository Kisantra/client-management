import { router } from '@inertiajs/react';
import { Check, Eye, LockKeyhole, RotateCcw, ShieldCheck } from 'lucide-react';
import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { TeamMember } from '@/data/team';
import type { AccessLevel, Module, Permissions } from '@/hooks/use-permissions';
import { cn } from '@/lib/utils';
import { update } from '@/routes/team/permissions';

export type PermissionMatrix = {
    labels: Record<string, string>;
    modules: Record<
        Module,
        { title: string; hint: string; requires?: Module[] }
    >;
    roles: Record<
        string,
        { allowed: Permissions; defaults: Permissions; revision: number }
    >;
};

export function RolePermissions({
    matrix,
    members,
}: {
    matrix: PermissionMatrix;
    members: TeamMember[];
}) {
    const heading = useRef<HTMLHeadingElement>(null);
    const [open, setOpen] = useState(false);
    const [role, setRole] = useState('manager');
    const [selected, setDraft] = useState(matrix.roles[role].allowed);
    const [saving, setSaving] = useState(false);
    const [discard, setDiscard] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [original, setOriginal] = useState(matrix.roles[role]);
    const locked = role === 'admin' || role === 'none';
    const name = matrix.labels[role];
    const modules = Object.keys(matrix.modules) as Module[];
    // Preserve choices if the admin toggles a dependency off and back on before saving.
    const draft = { ...selected };

    for (const key of modules) {
        if (matrix.modules[key].requires?.some((dep) => draft[dep] === 'off')) {
            draft[key] = 'off';
        }
    }

    const changes = modules.filter(
        (key) => original.allowed[key] !== draft[key],
    ).length;
    const visible = modules.filter((key) => draft[key] !== 'off').length;
    const isDefault = modules.every(
        (key) => draft[key] === original.defaults[key],
    );
    const readOnly = modules.every((key) => draft[key] !== 'manage');

    function limitToView() {
        const next = { ...draft };

        for (const key of modules) {
            if (next[key] === 'manage') {
                next[key] = 'view';
            }
        }

        setDraft(next);
    }

    const count = (id: string) =>
        members.filter((m) => m.isActive && (m.accessRole ?? 'none') === id)
            .length;

    function select(next: string) {
        setDiscard(null);
        setError('');

        if (!next) {
            setOpen(false);

            return;
        }

        setRole(next);
        setOriginal(matrix.roles[next]);
        setDraft(matrix.roles[next].allowed);
        setOpen(true);
    }

    function leave(next: string) {
        if (next === role || saving) {
            return;
        }

        if (changes) {
            setDiscard(next);
        } else {
            select(next);
        }
    }

    function save() {
        if (!changes || locked || saving) {
            return;
        }

        setSaving(true);
        setError('');
        router.patch(
            update.url(role),
            { permissions: draft, revision: original.revision },
            {
                preserveScroll: true,
                onSuccess: () => setOpen(false),
                onError: (errors) =>
                    setError(
                        Object.values(errors)[0] ||
                            'Gagal menyimpan izin. Coba lagi.',
                    ),
                onFinish: () => setSaving(false),
            },
        );
    }

    return (
        <Dialog
            open={open}
            onOpenChange={(value) => (value ? select(role) : leave(''))}
        >
            <DialogTrigger asChild>
                <Button
                    size="lg"
                    variant="outline"
                    className="bg-card font-semibold"
                >
                    <ShieldCheck aria-hidden />
                    Hak akses
                </Button>
            </DialogTrigger>
            <DialogContent
                className="flex h-[min(48rem,94dvh)] max-w-[calc(100%-1rem)] flex-col gap-0 overflow-hidden bg-card p-0 sm:max-w-[53rem] sm:p-0"
                onOpenAutoFocus={(event) => {
                    event.preventDefault();
                    heading.current?.focus();
                }}
            >
                <DialogHeader className="gap-1.5 border-b px-4 py-4 pr-10 sm:px-6 sm:py-5">
                    <DialogTitle
                        ref={heading}
                        tabIndex={-1}
                        className="flex items-center gap-2 text-lg font-extrabold tracking-tight outline-none"
                    >
                        <ShieldCheck
                            className="size-5 text-primary"
                            aria-hidden
                        />
                        Hak akses per role
                    </DialogTitle>
                    <DialogDescription className="text-sm leading-relaxed">
                        Pilih role dan atur akses tiap modul. Perubahan berlaku
                        untuk semua akun dengan role yang sama.
                    </DialogDescription>
                </DialogHeader>
                <div className="flex min-h-0 flex-1 flex-col sm:flex-row">
                    <div className="shrink-0 bg-background px-4 py-3 sm:w-44 sm:border-r sm:p-3">
                        <div
                            className="hidden flex-col gap-1 sm:flex"
                            aria-label="Pilih role"
                            role="group"
                        >
                            {Object.entries(matrix.labels).map(
                                ([id, label]) => (
                                    <button
                                        type="button"
                                        key={id}
                                        disabled={saving}
                                        aria-pressed={role === id}
                                        onClick={() => leave(id)}
                                        className={cn(
                                            'flex items-center justify-between rounded-md px-3 py-2.5 text-left transition-colors',
                                            role === id
                                                ? 'bg-primary-soft text-primary-deep'
                                                : 'hover:bg-neutral-soft',
                                        )}
                                    >
                                        <span className="grid gap-0.5">
                                            <span className="text-sm font-bold">
                                                {label}
                                            </span>
                                            <span
                                                className={cn(
                                                    'text-xs',
                                                    role !== id &&
                                                        'text-muted-foreground',
                                                )}
                                            >
                                                {count(id)} akun aktif
                                            </span>
                                        </span>
                                        {id === 'admin' || id === 'none' ? (
                                            <LockKeyhole
                                                className="size-4"
                                                aria-label="Terkunci"
                                            />
                                        ) : (
                                            role === id && (
                                                <Check
                                                    className="size-4"
                                                    aria-hidden
                                                />
                                            )
                                        )}
                                    </button>
                                ),
                            )}
                        </div>
                        <div className="sm:hidden">
                            <Select
                                value={role}
                                onValueChange={leave}
                                disabled={saving}
                            >
                                <SelectTrigger
                                    className="h-10 w-full bg-card font-semibold"
                                    aria-label="Pilih role"
                                >
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(matrix.labels).map(
                                        ([id, label]) => (
                                            <SelectItem key={id} value={id}>
                                                {label} · {count(id)} akun aktif
                                            </SelectItem>
                                        ),
                                    )}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                        <div className="flex flex-wrap items-center justify-between gap-1 border-b px-4 py-2.5 sm:px-6 sm:py-4">
                            {locked ? (
                                <p className="flex items-center gap-2 text-sm font-semibold">
                                    <LockKeyhole
                                        className="size-4 shrink-0 text-muted-foreground"
                                        aria-hidden
                                    />
                                    {role === 'admin'
                                        ? 'Admin selalu memiliki akses penuh.'
                                        : 'Pilih role di data anggota untuk memberi akses ke modul kerja.'}
                                </p>
                            ) : (
                                <>
                                    <div className="flex items-baseline gap-2">
                                        <h3 className="hidden text-base font-extrabold sm:block">
                                            {name}
                                        </h3>
                                        <span
                                            data-numeric
                                            className="text-xs font-semibold text-muted-foreground"
                                        >
                                            {visible}/{modules.length} modul
                                        </span>
                                    </div>
                                    <div className="flex items-center">
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={saving || readOnly}
                                            onClick={limitToView}
                                            className="gap-1.5 px-2 text-xs font-semibold has-[>svg]:px-2"
                                        >
                                            <Eye aria-hidden />
                                            Hanya lihat
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="ghost"
                                            disabled={saving || isDefault}
                                            onClick={() =>
                                                setDraft(original.defaults)
                                            }
                                            className="gap-1.5 px-2 text-xs font-semibold has-[>svg]:px-2"
                                        >
                                            <RotateCcw aria-hidden />
                                            Bawaan
                                        </Button>
                                    </div>
                                </>
                            )}
                        </div>
                        <div
                            key={role}
                            className="scroll-slim min-h-0 flex-1 overflow-y-auto overscroll-contain"
                            role="region"
                            aria-label={'Izin ' + name}
                        >
                            {modules.map((key) => (
                                <ModuleControl
                                    key={key}
                                    module={key}
                                    definitions={matrix.modules}
                                    role={role}
                                    draft={draft}
                                    original={original}
                                    disabled={locked || saving}
                                    onChange={(level) =>
                                        setDraft({ ...selected, [key]: level })
                                    }
                                />
                            ))}
                        </div>
                    </div>
                </div>
                {error && (
                    <p
                        className="border-t px-4 py-2 text-sm text-destructive"
                        role="alert"
                    >
                        {error}
                    </p>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 border-t px-4 py-3 sm:px-6 sm:py-4 max-[369px]:[&_button]:flex-1 max-[369px]:[&_button]:px-2">
                    {discard !== null ? (
                        <>
                            <span
                                className="mr-auto text-sm font-bold"
                                role="alert"
                            >
                                Buang perubahan untuk {name}?
                            </span>
                            <Button
                                variant="outline"
                                onClick={() => setDiscard(null)}
                            >
                                Lanjut edit
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={() => select(discard)}
                            >
                                Buang perubahan
                            </Button>
                        </>
                    ) : (
                        <>
                            <span
                                className="mr-auto text-xs font-semibold text-muted-foreground max-[369px]:basis-full"
                                aria-live="polite"
                            >
                                {changes
                                    ? changes + ' modul berubah'
                                    : 'Hanya Admin yang bisa mengubah izin.'}
                            </span>
                            <Button
                                variant="outline"
                                disabled={saving}
                                onClick={() => leave('')}
                            >
                                {changes ? 'Batal' : 'Tutup'}
                            </Button>
                            {!locked && (
                                <Button
                                    disabled={saving || !changes}
                                    onClick={save}
                                >
                                    {saving ? 'Menyimpan…' : 'Simpan izin'}
                                </Button>
                            )}
                        </>
                    )}
                </div>
            </DialogContent>
        </Dialog>
    );
}

const levels = [
    { id: 'off', label: 'Blokir' },
    { id: 'view', label: 'Lihat' },
    { id: 'manage', label: 'Kelola' },
] as const;

function ModuleControl({
    module,
    definitions,
    role,
    draft,
    original,
    disabled,
    onChange,
}: {
    module: Module;
    definitions: PermissionMatrix['modules'];
    role: string;
    draft: Permissions;
    original: PermissionMatrix['roles'][string];
    disabled: boolean;
    onChange: (level: AccessLevel) => void;
}) {
    const { title, hint, requires = [] } = definitions[module];
    const missing = requires
        .filter((dep) => draft[dep] === 'off')
        .map((dep) => definitions[dep].title);
    const blocked = missing.length > 0;
    const changed = original.allowed[module] !== draft[module];
    const detail = blocked
        ? 'Perlu akses ke ' + missing.join(' dan ') + '.'
        : module === 'team' && role === 'staff'
          ? 'Staf hanya bisa melihat anggota.'
          : hint;

    return (
        <fieldset
            disabled={disabled || blocked}
            className={cn(
                'relative flex min-w-0 flex-col gap-2 border-b px-4 py-3.5 last:border-b-0 md:flex-row md:items-center md:justify-between md:px-6 md:py-3',
                changed && 'bg-primary-soft/40',
            )}
        >
            <legend className="sr-only">{title}</legend>
            <div className="min-w-0">
                <p className="text-sm font-bold">
                    {title}
                    {changed && (
                        <span className="ml-2 text-xs font-semibold text-primary-deep">
                            Diubah
                        </span>
                    )}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {detail}
                </p>
            </div>
            <div className="grid shrink-0 grid-cols-3 gap-0.5 rounded-lg bg-neutral-soft p-1 md:w-56">
                {levels.map(({ id, label }) => {
                    const active = draft[module] === id;
                    const unavailable =
                        disabled ||
                        blocked ||
                        (id === 'manage' &&
                            original.defaults[module] === 'view');

                    return (
                        <label
                            key={id}
                            className={cn(
                                'relative flex min-h-9 items-center justify-center rounded-md px-1.5 text-xs font-bold transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring sm:min-h-8',
                                active
                                    ? id === 'manage'
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'bg-card text-foreground shadow-xs'
                                    : 'text-muted-foreground',
                                !disabled &&
                                    !active &&
                                    unavailable &&
                                    'opacity-50',
                                !unavailable && 'cursor-pointer',
                                !unavailable &&
                                    !active &&
                                    'hover:text-foreground',
                            )}
                        >
                            <input
                                type="radio"
                                className="sr-only"
                                name={module}
                                value={id}
                                checked={active}
                                disabled={unavailable}
                                onChange={() => onChange(id)}
                            />
                            {label}
                        </label>
                    );
                })}
            </div>
        </fieldset>
    );
}
