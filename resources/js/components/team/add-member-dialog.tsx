import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Field } from '@/components/leads/form-field';
import { AccessFields } from '@/components/team/access-fields';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { store as teamStore } from '@/routes/team';

export type Invite = {
    /** Filled when the row "Buatkan akun" started it: the PJ's exact name. */
    name?: string;
    /** Fresh per open, so every opening starts from a clean form. */
    stamp: number;
};

export function AddMemberDialog({
    invite,
    onClose,
}: {
    invite: Invite | null;
    onClose: () => void;
}) {
    /* The last request stays on screen while the dialog fades out. */
    const [last, setLast] = useState<Invite | null>(invite);

    if (invite && invite !== last) {
        setLast(invite);
    }

    const shown = invite ?? last;

    return (
        <Dialog
            open={invite !== null}
            onOpenChange={(open) => !open && onClose()}
        >
            <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card sm:max-w-lg">
                <DialogHeader>
                    <DialogTitle>Tambah Anggota</DialogTitle>
                    <DialogDescription>
                        Atur akses untuk rekan setim dan bagikan tautan aktivasi
                        secara pribadi.
                    </DialogDescription>
                </DialogHeader>

                {shown ? (
                    <MemberForm
                        key={shown.stamp}
                        prefillName={shown.name ?? ''}
                        onDone={onClose}
                    />
                ) : null}
            </DialogContent>
        </Dialog>
    );
}

type Errors = Partial<
    Record<'name' | 'email' | 'password' | 'role' | 'access_role', string>
>;

function MemberForm({
    prefillName,
    onDone,
}: {
    prefillName: string;
    onDone: () => void;
}) {
    const [name, setName] = useState(prefillName);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [invite, setInvite] = useState(true);
    const [activation, setActivation] = useState<{
        url: string;
        minutes: number;
    } | null>(null);
    const { assignableRoles } = usePage<{ assignableRoles: string[] }>().props;
    const [access, setAccess] = useState(
        assignableRoles.includes('none') ? '' : assignableRoles[0],
    );
    const [role, setRole] = useState('');
    const [errors, setErrors] = useState<Errors>({});
    const [saving, setSaving] = useState(false);

    const submit = (event: React.FormEvent) => {
        event.preventDefault();

        const next: Errors = {};

        if (!name.trim()) {
            next.name = 'Nama anggota wajib diisi.';
        }

        if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
            next.email = 'Alamat email tidak valid.';
        }

        if (!invite && password.length < 8) {
            next.password = 'Sandi minimal 8 karakter.';
        }

        setErrors(next);

        if (Object.keys(next).length > 0) {
            toast.error('Beberapa isian belum lengkap', {
                description: 'Yang perlu diperbaiki ditandai merah.',
            });

            return;
        }

        router.post(
            teamStore().url,
            {
                name: name.trim(),
                email: email.trim().toLowerCase(),
                invite,
                link_owner: Boolean(prefillName && name.trim() === prefillName),
                password: invite ? undefined : password,
                role: role.trim(),
                access_role: access || null,
            },
            {
                preserveScroll: true,
                onStart: () => setSaving(true),
                onFinish: () => setSaving(false),
                onFlash: (flash) => {
                    if (flash.activation) {
                        setActivation(
                            flash.activation as {
                                url: string;
                                minutes: number;
                            },
                        );
                    }
                },
                onSuccess: () => {
                    if (!invite) {
                        onDone();
                    }
                },
                onError: (serverErrors) => setErrors(serverErrors),
            },
        );
    };

    if (activation) {
        const link = new URL(activation.url, window.location.origin).href;

        const copy = async () => {
            try {
                await navigator.clipboard.writeText(link);
                toast.success('Tautan aktivasi disalin');
            } catch {
                document
                    .querySelector<HTMLInputElement>('#activation-link')
                    ?.select();
                toast.info('Salin tautan yang dipilih secara manual.');
            }
        };

        return (
            <div className="flex min-w-0 flex-col gap-4">
                <Field
                    id="activation-link"
                    label="Tautan aktivasi"
                    hint={`Berlaku ${activation.minutes} menit untuk satu kali pemakaian. Salin sebelum menutup jendela ini.`}
                >
                    <Input
                        id="activation-link"
                        readOnly
                        value={link}
                        onFocus={(event) => event.target.select()}
                    />
                </Field>
                <p className="text-sm text-muted-foreground">
                    Kirim hanya ke{' '}
                    <strong className="break-all text-foreground">
                        {email.trim().toLowerCase()}
                    </strong>
                    . Anggota akan membuat sandi saat membuka tautan ini.
                </p>
                <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={onDone}>
                        Selesai
                    </Button>
                    <Button onClick={copy}>Salin tautan</Button>
                </div>
            </div>
        );
    }

    return (
        <form onSubmit={submit} className="flex flex-col gap-4">
            <Field
                id="member-name"
                label="Nama"
                error={errors.name}
                hint={
                    prefillName
                        ? 'Persis nama PJ di kalender, supaya beban kerjanya langsung tersambung.'
                        : 'Gunakan nama yang mudah dikenali saat memilih PJ.'
                }
            >
                <Input
                    id="member-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="off"
                    aria-invalid={Boolean(errors.name)}
                    aria-describedby={
                        errors.name ? 'member-name-error' : 'member-name-hint'
                    }
                />
            </Field>

            <Field id="member-email" label="Email" error={errors.email}>
                <Input
                    id="member-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="nama@kantor.co.id"
                    autoComplete="off"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={
                        errors.email ? 'member-email-error' : undefined
                    }
                />
            </Field>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold">
                <input
                    type="checkbox"
                    checked={invite}
                    onChange={(event) => setInvite(event.target.checked)}
                    className="size-4 accent-primary"
                />
                Anggota membuat sandi lewat tautan aktivasi
            </label>
            {!invite && (
                <Field
                    id="member-password"
                    label="Sandi awal"
                    error={errors.password}
                    hint="Minimal 8 karakter."
                >
                    <Input
                        id="member-password"
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        autoComplete="new-password"
                        aria-invalid={Boolean(errors.password)}
                        aria-describedby={
                            errors.password
                                ? 'member-password-error'
                                : 'member-password-hint'
                        }
                    />
                </Field>
            )}

            <AccessFields
                role={role}
                setRole={setRole}
                access={access}
                setAccess={setAccess}
                errors={errors}
            />

            <div className="mt-1 flex justify-end gap-2.5">
                <Button type="button" variant="outline" onClick={onDone}>
                    Batal
                </Button>
                <Button type="submit" className="shadow-teal" disabled={saving}>
                    {saving
                        ? 'Menyimpan…'
                        : invite
                          ? 'Buat Undangan'
                          : 'Simpan Anggota'}
                </Button>
            </div>
        </form>
    );
}
