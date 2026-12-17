import { http } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import {
    formatOfficeCoordinates,
    parseOfficeCoordinates,
} from '@/components/leads/office-coordinates';
import type { OfficePoint } from '@/components/leads/office-coordinates';
import type { OfficePrecision } from '@/data/leads';
import { locate } from '@/routes/leads';

type Match = {
    lat: number;
    lng: number;
    label: string;
    kind: 'street' | 'area' | 'place';
};

type Address = { address: string; city: string };
type Search = Address & { immediate: boolean };
type Results = { matches: Match[]; selected: Match | null };

function searchable({ address, city }: Address) {
    return address.trim()
        ? address.trim().length >= 4
        : city.trim().length >= 3;
}

export function useOfficeLocation(
    lead: {
        address: string | null;
        city: string | null;
        office: OfficePoint;
        officePrecision: OfficePrecision;
    } | null,
) {
    const [fields, setFields] = useState({
        address: lead?.address ?? '',
        city: lead?.city ?? '',
    });
    // Saved pins and manual edits always win over suggestions, including late responses.
    const [manual, setManual] = useState({
        text: formatOfficeCoordinates(lead?.office ?? null),
        precision: lead?.officePrecision ?? null,
        recenter: false,
    });
    const [query, setQuery] = useState<Search | null>(null);
    const [results, setResults] = useState<Results | null>(null);
    const [failed, setFailed] = useState(false);
    const [touched, setTouched] = useState(false);
    const selected = results?.selected;
    const text = selected ? formatOfficeCoordinates(selected) : manual.text;
    const point = parseOfficeCoordinates(text);
    const locked = manual.text.trim() !== '';
    const precision = selected
        ? selected.kind === 'place'
            ? null
            : selected.kind
        : manual.precision;

    useEffect(() => {
        if (!query) {
            return;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(
            async () => {
                try {
                    const response = await http.getClient().request({
                        ...locate(),
                        headers: { Accept: 'application/json' },
                        data: { address: query.address, city: query.city },
                        signal: AbortSignal.any([
                            controller.signal,
                            AbortSignal.timeout(8000),
                        ]),
                    });
                    const { results: matches }: { results: Match[] } =
                        JSON.parse(response.data);

                    if (!controller.signal.aborted) {
                        setResults({
                            matches,
                            selected: locked ? null : (matches[0] ?? null),
                        });
                    }
                } catch {
                    if (!controller.signal.aborted) {
                        setFailed(true);
                    }
                } finally {
                    if (!controller.signal.aborted) {
                        setQuery(null);
                    }
                }
            },
            query.immediate ? 0 : 1100,
        );

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [query, locked]);

    function search(next: Address, immediate: boolean) {
        setResults(null);
        setFailed(false);
        setQuery(searchable(next) ? { ...next, immediate } : null);
    }

    function setField(field: keyof Address, value: string) {
        const next = { ...fields, [field]: value };
        setFields(next);
        search(next, false);
    }

    function setManualPoint(value: string, recenter: boolean) {
        setManual({ text: value, recenter, precision: null });
        setResults(null);
        setFailed(false);
        setQuery(null);
    }

    function select(match: Match) {
        setManual({ text: '', recenter: false, precision: null });
        setResults({ matches: results?.matches ?? [], selected: match });
    }

    return {
        ...fields,
        setField,
        text,
        point,
        precision,
        touched,
        setTouched,
        setManualPoint,
        select,
        selected,
        matches: results?.matches,
        failed,
        locked,
        recenter: !!selected || manual.recenter,
        search: () => search(fields, true),
        searchable: searchable(fields),
        loading: !!query,
        invalid: !!text.trim() && !point,
    };
}
