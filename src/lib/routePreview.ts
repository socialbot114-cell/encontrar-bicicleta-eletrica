import type { RoutePreview, TrackPoint } from '../types/activity';
import { splitSegments } from './activityMetrics';

/** Points kept per route sketch. Enough for a recognisable shape in a 56 px thumbnail. */
export const PREVIEW_MAX_POINTS = 48;

const toRad = (deg: number) => (deg * Math.PI) / 180;

/**
 * Reduces a track to a small, normalised sketch for the history list.
 * Longitude is scaled by cos(latitude) so east-west distances keep their real proportion.
 * Segment breaks (pauses) stay as separate polylines. Each segment keeps its first and last point.
 */
export function buildRoutePreview(points: TrackPoint[], maxPoints = PREVIEW_MAX_POINTS): RoutePreview {
    const segments = splitSegments(points).filter((segment) => segment.length >= 2);
    const total = segments.reduce((sum, segment) => sum + segment.length, 0);
    if (total < 2) return [];

    let latSum = 0;
    for (const segment of segments) {
        for (const [lat] of segment) latSum += lat;
    }
    const kx = Math.cos(toRad(latSum / total));
    const project = ([lat, lon]: [number, number]): [number, number] => [lon * kx, -lat];

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const segment of segments) {
        for (const point of segment) {
            const [x, y] = project(point);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
        }
    }

    const span = Math.max(maxX - minX, maxY - minY);
    if (!(span > 0)) return [];
    const offsetX = (1 - (maxX - minX) / span) / 2;
    const offsetY = (1 - (maxY - minY) / span) / 2;
    const round = (value: number) => Math.round(value * 1000) / 1000;

    const stride = Math.max(1, Math.ceil(total / maxPoints));
    const preview: RoutePreview = [];
    let segmentStart = 0;
    for (const segment of segments) {
        const kept: [number, number][] = [];
        segment.forEach((point, index) => {
            const globalIndex = segmentStart + index;
            const isEdge = index === 0 || index === segment.length - 1;
            if (!isEdge && globalIndex % stride !== 0) return;
            const [x, y] = project(point);
            kept.push([round(((x - minX) / span) + offsetX), round(((y - minY) / span) + offsetY)]);
        });
        if (kept.length >= 2) preview.push(kept);
        segmentStart += segment.length;
    }
    return preview;
}
