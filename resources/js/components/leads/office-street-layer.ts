import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { StyleSpecification } from 'maplibre-gl';

// Roads stay legible over cool land, light blue rivers and green parks.
// Preserve OpenFreeMap's place labels, POIs and language fallbacks.
const fills: Record<string, string> = {
    water: '#a3d5ff',
    park: '#c3eac8',
    landuse_residential: '#eef1f3',
    landcover_wood: '#b8e4c4',
    landcover_grass: '#cdf0d5',
    landuse_pitch: '#b4e4ca',
    landuse_school: '#f0eee4',
    building: '#e1e5e9',
};

export async function streetLayer(signal: AbortSignal) {
    const response = await fetch(
        'https://tiles.openfreemap.org/styles/liberty',
        { signal },
    );

    if (!response.ok) {
        throw new Error('Peta jalan tidak tersedia.');
    }

    const style: StyleSpecification = await response.json();
    style.layers = style.layers.filter((layer) => layer.id !== 'building-3d');

    for (const layer of style.layers) {
        if (layer.id === 'building') {
            delete layer.maxzoom;
        }

        if (layer.type === 'background') {
            layer.paint = { 'background-color': '#f6f7f8' };
        } else if (layer.type === 'fill' && fills[layer.id]) {
            layer.paint = { ...layer.paint, 'fill-color': fills[layer.id] };
        } else if (
            layer.type === 'line' &&
            /^(road|bridge|tunnel)_/.test(layer.id) &&
            !layer.id.includes('rail')
        ) {
            const casing = layer.id.endsWith('_casing');
            const main = /trunk|motorway|secondary/.test(layer.id);
            layer.paint = {
                ...layer.paint,
                'line-color': casing
                    ? main
                        ? '#a3b3c3'
                        : '#d3dae1'
                    : '#ffffff',
            };
        } else if (
            layer.type === 'symbol' &&
            /^(label_|highway-name)/.test(layer.id)
        ) {
            layer.paint = {
                ...layer.paint,
                'text-color': '#414c57',
                'text-halo-color': '#ffffff',
            };
        }
    }

    return maplibreGL({ style, interactive: false, attributionControl: false });
}
