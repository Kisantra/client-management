import type { ServiceChoices } from '@/data/leads';

export type ServiceInput = { items: string[]; text: string };
export type ServiceInputs = Record<string, ServiceInput>;

export function initialServices(choices: ServiceChoices = {}): ServiceInputs {
    return Object.fromEntries(
        Object.entries(choices).map(([main, items]) => [
            main,
            { items, text: '' },
        ]),
    );
}

const clean = (text: string) => text.trim().replace(/\s+/gu, ' ');
const key = (text: string) => clean(text).toLowerCase();

// Include the last typed name even if the user clicks Save without pressing Enter.
export function serviceGroups(catalog: ServiceChoices, inputs: ServiceInputs) {
    const mains = Object.keys(catalog);
    const picked = mains.filter((main) => Object.hasOwn(inputs, main));

    return picked.map((main) => {
        const { items, text } = inputs[main];
        const typed = key(text);
        const matches = (name: string) => key(name) === typed;
        const active = items.find(matches);
        const duplicate = active !== undefined;
        const existing = catalog[main].find(matches);
        const name = existing ?? clean(text);
        const other =
            typed &&
            mains.find(
                (category) =>
                    category !== main &&
                    (catalog[category].some(matches) ||
                        inputs[category]?.items.some(matches) ||
                        matches(inputs[category]?.text ?? '')),
            );
        let error = '';

        if (name && (matches('semua') || mains.some(matches))) {
            error = 'Pilih nama yang lebih spesifik untuk sublayanan ini.';
        } else if (other) {
            error = 'Sublayanan ini sudah ada di ' + other + '.';
        } else if (Array.from(name).length > 80) {
            error = 'Nama sublayanan maksimal 80 karakter.';
        }

        const canAdd = !!name && !duplicate && !error;
        const subservices = canAdd ? [...items, name] : items;

        const matchingLabel = active ?? existing;

        return {
            main,
            items,
            text,
            matchingLabel,
            duplicate,
            error,
            canAdd,
            subservices,
        };
    });
}

export type ServiceGroup = ReturnType<typeof serviceGroups>[number];

export function servicePayload(
    catalog: ServiceChoices,
    groups: ServiceGroup[],
) {
    return groups.map(({ main, subservices }) => ({
        main,
        subservices: subservices.filter((sub) => catalog[main].includes(sub)),
        custom: subservices.filter((sub) => !catalog[main].includes(sub)),
    }));
}
