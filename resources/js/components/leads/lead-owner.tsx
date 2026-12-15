import { useInitials } from '@/hooks/use-initials';

export function LeadOwner({
    owner,
    labelled = false,
}: {
    owner: string | null;
    labelled?: boolean;
}) {
    const initials = useInitials();

    return (
        <span className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            {labelled ? (
                <span className="shrink-0">Penanggung jawab</span>
            ) : owner ? (
                <span
                    aria-hidden
                    className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-[0.6875rem] font-extrabold text-primary-deep"
                >
                    {initials(owner)}
                </span>
            ) : null}
            {owner ? (
                <span
                    className="line-clamp-2 font-semibold wrap-anywhere text-secondary-foreground"
                    title={owner}
                >
                    {owner}
                </span>
            ) : (
                <span>Belum ditentukan</span>
            )}
        </span>
    );
}
