import { http } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { duplicates } from '@/routes/leads';

type Identity = {
    company: string;
    phone: string;
    email: string;
    npwp: string;
};

export type DuplicateCheck = {
    total: number;
    matches: {
        id: number;
        company: string;
        stage: string;
        archived: boolean;
        owner: string | null;
        fields: (keyof Identity)[];
    }[];
    confirmation: string | null;
};

type Lookup = {
    key: string;
    result: DuplicateCheck | null;
    fromSave?: boolean;
};

export function useLeadDuplicates(
    { company, email, phone, npwp }: Identity,
    editing?: number,
) {
    const [lookup, setLookup] = useState<Lookup | null>(null);
    const [retry, setRetry] = useState(0);
    const key = JSON.stringify([editing, company, email, phone, npwp, retry]);
    const checkedOnSave = lookup?.key === key && lookup.fromSave === true;

    useEffect(() => {
        // The write-time result supersedes any request still in flight.
        if (checkedOnSave) {
            return;
        }

        if (
            company.trim().length < 3 &&
            !email.includes('@') &&
            phone.replace(/\D/g, '').length < 8 &&
            npwp.replace(/\D/g, '').length < 15
        ) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                const response = await http.getClient().request({
                    ...duplicates(),
                    headers: { Accept: 'application/json' },
                    data: { company, email, phone, npwp, editing },
                    signal: AbortSignal.any([
                        controller.signal,
                        AbortSignal.timeout(6000),
                    ]),
                });
                const result: DuplicateCheck = JSON.parse(response.data);

                if (!controller.signal.aborted) {
                    setLookup({ key, result });
                }
            } catch {
                if (!controller.signal.aborted) {
                    setLookup({ key, result: null });
                }
            }
        }, 450);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [company, email, phone, npwp, editing, key, checkedOnSave]);

    // Hide a previous identity's results immediately, including during the debounce.
    const current = lookup?.key === key ? lookup.result : undefined;

    return {
        result: current?.total ? current : null,
        failed: current === null,
        retry: () => setRetry((value) => value + 1),
        updateFromSave: (result: DuplicateCheck) =>
            setLookup({ key, result, fromSave: true }),
    };
}
