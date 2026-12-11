export type OfficePoint = { lat: number; lng: number } | null;

/** Match the six decimal places stored for an office location. */
function coordinate(value: number): number {
    return Number(value.toFixed(6));
}

export function formatOfficeCoordinates(point: OfficePoint): string {
    return point ? `${coordinate(point.lat)}, ${coordinate(point.lng)}` : '';
}

export function parseOfficeCoordinates(text: string): OfficePoint {
    // A semicolon also allows Indonesian decimal commas, e.g. -0,5; 117,15.
    const parts = text.includes(';')
        ? text.split(';').map((part) => part.trim().replace(',', '.'))
        : text.trim().split(/\s*,\s*|\s+/);

    if (
        parts.length !== 2 ||
        !parts.every((part) => /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(part))
    ) {
        return null;
    }

    const [lat, lng] = parts.map(Number);

    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return null;
    }

    return { lat: coordinate(lat), lng: coordinate(lng) };
}
