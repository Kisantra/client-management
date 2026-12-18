import { Newspaper } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

/**
 * The publisher's own cover, shown the way a link preview would be. Their
 * server, not ours: no referrer, so sites that refuse hotlinks still answer.
 * A missing or broken picture leaves a quiet plate of the same size rather
 * than a gap, so the headlines beside it stay aligned.
 */
export function NewsCover({
    image,
    className,
}: {
    image: string | null;
    className?: string;
}) {
    const [failed, setFailed] = useState(false);

    return (
        <span
            className={cn(
                'block aspect-[16/10] overflow-hidden rounded-md bg-neutral-soft',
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
        </span>
    );
}
