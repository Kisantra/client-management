import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Layers, LocateFixed, Minus, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';
import type { OfficeMapProps } from '@/components/leads/office-map';
import { cn } from '@/lib/utils';

const SAMARINDA: L.LatLngTuple = [-0.5022, 117.1536];
const DEFAULT_ZOOM = 13;
const OFFICE_ZOOM = 17;

function pinZoom(precision: OfficeMapProps['precision']) {
    return precision === 'area'
        ? 12
        : precision === 'street'
          ? 16
          : OFFICE_ZOOM;
}

const pin = L.divIcon({
    className: 'drop-shadow-md',
    iconSize: [36, 46],
    iconAnchor: [18, 45],
    html: `
        <svg viewBox="0 0 36 46" width="36" height="46" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M18 45C15 36 2 28 2 17a16 16 0 1 1 32 0c0 11-13 19-16 28Z" fill="#e33f37" stroke="white" stroke-width="2" stroke-linejoin="round"/>
            <circle cx="18" cy="17" r="6" fill="#a42723"/>
        </svg>
    `,
});

type Basemap = 'street' | 'classic' | 'fallback';

function MapLayer({
    point,
    recenter,
    precision,
    readOnly,
    onChange,
    mode,
    onFallback,
}: OfficeMapProps & {
    mode: Basemap;
    onFallback: () => void;
}) {
    const map = useMapEvents({
        click(event) {
            if (!readOnly) {
                onChange(event.latlng.wrap());
            }
        },
    });

    useEffect(() => {
        const observer = new ResizeObserver(() =>
            map.invalidateSize({ pan: false }),
        );
        observer.observe(map.getContainer());

        return () => observer.disconnect();
    }, [map]);

    useEffect(() => {
        if (mode !== 'street') {
            return;
        }

        const controller = new AbortController();
        const { signal } = controller;
        let layer: L.MaplibreGL | undefined;
        const timer = window.setTimeout(onFallback, 10000);
        async function load() {
            try {
                if (
                    !window.WebGL2RenderingContext ||
                    !document.createElement('canvas').getContext('webgl2')
                ) {
                    onFallback();

                    return;
                }

                const { streetLayer } = await import('./office-street-layer');
                const streets = await streetLayer(signal);

                if (signal.aborted) {
                    return;
                }

                layer = streets;
                streets.addTo(map);
                const gl = streets.getMaplibreMap();
                gl.once('load', () => window.clearTimeout(timer));
                gl.on('error', (event) => {
                    if (
                        !signal.aborted &&
                        (!gl.isStyleLoaded() ||
                            ('sourceId' in event &&
                                event.sourceId === 'openmaptiles'))
                    ) {
                        onFallback();
                    }
                });
            } catch {
                if (!signal.aborted) {
                    onFallback();
                }
            }
        }
        void load();

        return () => {
            controller.abort();
            window.clearTimeout(timer);

            if (layer?.getMaplibreMap()) {
                layer.remove();
            } else {
                layer?.getContainer()?.remove();
            }
        };
    }, [map, mode, onFallback]);

    const zoom = pinZoom(precision);
    const lat = point?.lat;
    const lng = point?.lng;
    useEffect(() => {
        if (!recenter || lat === undefined || lng === undefined) {
            return;
        }

        const timer = window.setTimeout(() => {
            map.setView([lat, lng], zoom, { animate: false });
        }, 250);

        return () => window.clearTimeout(timer);
    }, [map, recenter, lat, lng, zoom]);

    return mode === 'street' ? null : (
        <TileLayer
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
            referrerPolicy="strict-origin-when-cross-origin"
        />
    );
}

const control =
    'grid size-10 place-items-center text-secondary-foreground transition-colors hover:bg-neutral-soft hover:text-primary-deep focus-visible:z-10';
const floating =
    'absolute z-[500] overflow-hidden rounded-md bg-card shadow-lift-lg';

export default function OfficeMapLeaflet({
    point,
    onChange,
    recenter = false,
    readOnly = false,
    className,
    precision,
}: OfficeMapProps) {
    const map = useRef<L.Map>(null);
    const [mode, setMode] = useState<Basemap>('street');
    const showFallback = useCallback(() => setMode('fallback'), []);
    const center: L.LatLngTuple = point ? [point.lat, point.lng] : SAMARINDA;
    const level = point ? pinZoom(precision) : DEFAULT_ZOOM;
    const label = mode === 'street' ? 'Peta jalan' : 'Peta klasik';

    return (
        <div className={cn('flex min-w-0 flex-col gap-2', className)}>
            <div
                className={cn(
                    'relative isolate z-0 overflow-hidden rounded-lg border border-border bg-neutral-soft',
                    readOnly ? 'h-56' : 'h-80 sm:h-[24rem]',
                )}
            >
                <MapContainer
                    ref={map}
                    center={center}
                    zoom={level}
                    minZoom={3}
                    maxZoom={19}
                    scrollWheelZoom={false}
                    zoomControl={false}
                    attributionControl={false}
                    className={cn(
                        'size-full',
                        !readOnly && '[&.leaflet-container]:cursor-crosshair',
                    )}
                >
                    <MapLayer
                        {...{
                            point,
                            onChange,
                            recenter,
                            readOnly,
                            precision,
                            mode,
                        }}
                        onFallback={showFallback}
                    />
                    {point && (
                        <Marker
                            position={[point.lat, point.lng]}
                            icon={pin}
                            draggable={!readOnly}
                            autoPan
                            title={
                                readOnly
                                    ? 'Lokasi kantor'
                                    : 'Seret untuk memindahkan pin'
                            }
                            eventHandlers={{
                                dragend: (event) =>
                                    onChange(event.target.getLatLng().wrap()),
                            }}
                        />
                    )}
                </MapContainer>
                <button
                    type="button"
                    className={cn(
                        floating,
                        'top-3 left-3 inline-flex h-10 items-center gap-2 px-3 text-xs font-bold hover:bg-neutral-soft',
                    )}
                    title={
                        mode === 'street'
                            ? 'Tampilkan peta klasik'
                            : 'Tampilkan peta jalan'
                    }
                    aria-label={
                        mode === 'street'
                            ? 'Tampilkan peta klasik'
                            : 'Tampilkan peta jalan'
                    }
                    onClick={() =>
                        setMode(mode === 'street' ? 'classic' : 'street')
                    }
                >
                    <Layers aria-hidden className="size-4 text-primary-deep" />
                    {label}
                </button>
                <button
                    type="button"
                    onClick={() => map.current?.setView(center, level)}
                    title={point ? 'Kembali ke pin' : 'Kembali ke Samarinda'}
                    aria-label={
                        point ? 'Kembali ke pin' : 'Kembali ke Samarinda'
                    }
                    className={cn(
                        control,
                        floating,
                        'right-3 bottom-[6.5rem] rounded-full',
                    )}
                >
                    <LocateFixed className="size-5" aria-hidden />
                </button>
                <div
                    className={cn(
                        floating,
                        'right-3 bottom-3 flex flex-col divide-y divide-border',
                    )}
                >
                    <button
                        type="button"
                        aria-label="Perbesar peta"
                        title="Perbesar peta"
                        className={control}
                        onClick={() => map.current?.zoomIn()}
                    >
                        <Plus aria-hidden className="size-5" />
                    </button>
                    <button
                        type="button"
                        aria-label="Perkecil peta"
                        title="Perkecil peta"
                        className={control}
                        onClick={() => map.current?.zoomOut()}
                    >
                        <Minus aria-hidden className="size-5" />
                    </button>
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                {readOnly && precision && (
                    <span>
                        Perkiraan lokasi berdasarkan{' '}
                        {precision === 'street' ? 'jalan' : 'wilayah'}.
                    </span>
                )}
                {!readOnly && (
                    <span className="flex items-center gap-1.5">
                        <Crosshair
                            aria-hidden
                            className="size-3.5 shrink-0 text-primary-deep"
                        />
                        {point
                            ? precision && !recenter
                                ? 'Perkiraan lokasi. Geser pin untuk menyesuaikan.'
                                : 'Geser pin untuk menyesuaikan lokasi.'
                            : 'Ketuk peta untuk memasang pin.'}
                    </span>
                )}
                {!readOnly && point && (
                    <button
                        type="button"
                        onClick={() => onChange(null)}
                        className="inline-flex items-center gap-1 rounded-sm py-1 font-bold hover:text-destructive"
                    >
                        <X aria-hidden className="size-3.5" />
                        Hapus pin
                    </button>
                )}
                <span className="ml-auto inline-flex flex-wrap items-center gap-x-1 text-[0.6875rem] [&_a:hover]:underline">
                    {mode === 'street' && (
                        <>
                            <a
                                href="https://openfreemap.org"
                                target="_blank"
                                rel="noreferrer"
                            >
                                OpenFreeMap
                            </a>
                            <a
                                href="https://openmaptiles.org/"
                                target="_blank"
                                rel="noreferrer"
                            >
                                © OpenMapTiles
                            </a>
                        </>
                    )}
                    <a
                        href="https://www.openstreetmap.org/copyright"
                        target="_blank"
                        rel="noreferrer"
                    >
                        © OpenStreetMap
                    </a>
                </span>
            </div>
        </div>
    );
}
