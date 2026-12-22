import { usePage } from '@inertiajs/react';
import { Field } from '@/components/leads/form-field';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';

type Props = {
    role: string;
    setRole: (value: string) => void;
    access: string;
    setAccess: (value: string) => void;
    errors: Partial<Record<'role' | 'access_role', string>>;
};

export function AccessFields({
    role,
    setRole,
    access,
    setAccess,
    errors,
}: Props) {
    const { accessRoles, assignableRoles } = usePage<{
        accessRoles: Record<string, string>;
        assignableRoles: string[];
    }>().props;

    return (
        <div className="grid gap-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field
                    id="access-role"
                    label="Role akses"
                    error={errors.access_role}
                >
                    <Select
                        value={access || 'none'}
                        onValueChange={(value) =>
                            setAccess(value === 'none' ? '' : value)
                        }
                    >
                        <SelectTrigger
                            id="access-role"
                            className="w-full"
                            aria-invalid={!!errors.access_role}
                            aria-describedby={
                                errors.access_role
                                    ? 'access-role-error'
                                    : 'access-hint'
                            }
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {assignableRoles.includes('none') && (
                                <SelectItem value="none">Tanpa role</SelectItem>
                            )}
                            {Object.entries(accessRoles)
                                .filter(([key]) =>
                                    assignableRoles.includes(key),
                                )
                                .map(([key, label]) => (
                                    <SelectItem key={key} value={key}>
                                        {label}
                                    </SelectItem>
                                ))}
                        </SelectContent>
                    </Select>
                </Field>
                <Field
                    id="member-role"
                    label="Jabatan"
                    optional
                    error={errors.role}
                >
                    <Input
                        id="member-role"
                        placeholder="Mis. Desainer"
                        value={role}
                        maxLength={60}
                        onChange={(event) => setRole(event.target.value)}
                        autoComplete="off"
                        aria-invalid={!!errors.role}
                        aria-describedby={
                            errors.role ? 'member-role-error' : undefined
                        }
                    />
                </Field>
            </div>
            <p
                id="access-hint"
                className="text-xs leading-relaxed text-muted-foreground"
            >
                {access
                    ? 'Izin mengikuti pengaturan role. Kamu hanya bisa memilih role dengan izin yang sama atau lebih terbatas.'
                    : 'Tanpa role, anggota hanya bisa membuka profil dan dashboard kosong sampai diberi akses.'}
            </p>
        </div>
    );
}
