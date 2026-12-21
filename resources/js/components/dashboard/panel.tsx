import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Props = {
    id?: string;
    icon?: LucideIcon;
    title: string;
    meta?: ReactNode;
    action?: ReactNode;
    children: ReactNode;
    footer?: ReactNode;
    className?: string;
    bodyClassName?: string;
};

export function WidgetHeading({
    icon: Icon,
    children,
}: {
    icon: LucideIcon;
    children: ReactNode;
}) {
    return (
        <h2 className="flex min-w-0 items-center gap-2 text-base font-extrabold tracking-[-0.02em]">
            <Icon
                aria-hidden
                className="size-5 shrink-0 text-primary"
                strokeWidth={1.9}
            />
            {children}
        </h2>
    );
}

export function Panel({
    icon,
    id,
    title,
    meta,
    action,
    children,
    footer,
    className,
    bodyClassName,
}: Props) {
    return (
        <section
            id={id}
            className={cn(
                'flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-card p-5 shadow-lift',
                className,
            )}
        >
            <header
                className={cn(
                    'mb-4 flex items-center justify-between gap-3',
                    icon && 'mb-3 flex-wrap gap-y-2',
                )}
            >
                {icon ? (
                    <WidgetHeading icon={icon}>{title}</WidgetHeading>
                ) : (
                    <h2 className="text-base font-extrabold tracking-[-0.02em]">
                        {title}
                    </h2>
                )}
                {action ??
                    (meta ? (
                        <span className="shrink-0 rounded-full bg-neutral-soft px-2.5 py-1 text-xs font-semibold text-muted-foreground">
                            {meta}
                        </span>
                    ) : null)}
            </header>

            <div className={cn('min-h-0', bodyClassName)}>{children}</div>

            {footer ? (
                <div className="mt-auto border-t border-border pt-3">
                    {footer}
                </div>
            ) : null}
        </section>
    );
}
