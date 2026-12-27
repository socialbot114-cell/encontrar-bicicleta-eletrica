import type { TrackPoint } from '../types/activity';

/** Fixes worse than this are noise for cycling and are dropped. */
export const MAX_FIX_ACCURACY_M = 35;
/** Fixes closer than this to the previous point are GPS jitter while stopped. */
export const MIN_STEP_M = 3;
/** While stopped, still record a point at least this often so the route stays continuous. */
export const KEEPALIVE_MS = 15_000;
/** A silence longer than this splits the route (app in background, GPS lost). */
export const BREAK_GAP_MS = 60_000;
/** Below ~2.5 km/h the rider counts as stopped for moving time. */
export const MIN_MOVING_MPS = 0.7;
/** ~108 km/h: anything faster between two fixes is a GPS jump, not a ride. */
export const MAX_PLAUSIBLE_MPS = 30;
/** Top speed is measured over at least this window, which smooths timestamp jitter. */
export const MAX_SPEED_WINDOW_MS = 5_000;

const EARTH_RADIUS_M = 6_371_000;

const toRad = (deg: number) => (deg * Math.PI) / 180;

export function haversineMeters(aLat: number, aLon: number, bLat: number, bLon: number): number {
    const dLat = toRad(bLat - aLat);
    const dLon = toRad(bLon - aLon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
    return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface RawFix {
    lat: number;
    lon: number;
    t: number;
    acc: number;
    alt: number | null;
}

/** True when `next` must not be connected to `prev` (pause, restart, or a long silence). */
export function isSegmentBreak(prev: TrackPoint, next: TrackPoint): boolean {
    return next.brk === true || next.t <= prev.t || next.t - prev.t > BREAK_GAP_MS;
}

/** Decides whether a raw GPS fix becomes a route point. `last` is null at the start of a segment. */
export function shouldAcceptFix(last: TrackPoint | null, fix: RawFix): boolean {
    if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lon) || !Number.isFinite(fix.t)) return false;
    if (!Number.isFinite(fix.acc) || fix.acc > MAX_FIX_ACCURACY_M) return false;
    if (!last) return true;
    if (fix.t <= last.t) return false;

    const dt = fix.t - last.t;
    const distance = haversineMeters(last.lat, last.lon, fix.lat, fix.lon);
    if (distance < MIN_STEP_M && dt < KEEPALIVE_MS) return false;
    if (dt <= BREAK_GAP_MS && distance / (dt / 1000) > MAX_PLAUSIBLE_MPS) return false;
    return true;
}

export interface TrackTotals {
    distanceMeters: number;
    movingMs: number;
    maxSpeedMps: number;
}

export function summarizeTrack(points: TrackPoint[]): TrackTotals {
    let distanceMeters = 0;
    let movingMs = 0;
    let maxSpeedMps = 0;
    // Max speed is measured over windows of at least MAX_SPEED_WINDOW_MS: fix-to-fix speed
    // swings wildly when timestamps are irregular, and that noise is not a real top speed.
    let anchor: TrackPoint | null = null;

    for (let i = 1; i < points.length; i++) {
        const prev = points[i - 1];
        const cur = points[i];
        if (isSegmentBreak(prev, cur)) {
            anchor = null;
            continue;
        }

        const distance = haversineMeters(prev.lat, prev.lon, cur.lat, cur.lon);
        const dtMs = cur.t - prev.t;
        const speed = distance / (dtMs / 1000);

        distanceMeters += distance;
        if (speed >= MIN_MOVING_MPS) movingMs += dtMs;

        if (!anchor) anchor = prev;
        if (cur.t - anchor.t >= MAX_SPEED_WINDOW_MS) {
            const windowSpeed = haversineMeters(anchor.lat, anchor.lon, cur.lat, cur.lon) / ((cur.t - anchor.t) / 1000);
            if (windowSpeed <= MAX_PLAUSIBLE_MPS) maxSpeedMps = Math.max(maxSpeedMps, windowSpeed);
            anchor = cur;
        }
    }

    return { distanceMeters, movingMs, maxSpeedMps };
}

/** Speed over the last `windowMs`, smoothing per-fix noise. Returns 0 when there is no recent movement data. */
export function currentSpeedMps(points: TrackPoint[], now: number, windowMs = 20_000): number {
    let distance = 0;
    let time = 0;

    for (let i = points.length - 1; i >= 1; i--) {
        const prev = points[i - 1];
        const cur = points[i];
        if (now - cur.t > windowMs || isSegmentBreak(prev, cur)) break;
        distance += haversineMeters(prev.lat, prev.lon, cur.lat, cur.lon);
        time += cur.t - prev.t;
    }

    return time > 0 ? distance / (time / 1000) : 0;
}

/** Splits a track into continuous polyline segments for drawing. */
export function splitSegments(points: TrackPoint[]): [number, number][][] {
    const segments: [number, number][][] = [];
    points.forEach((point, index) => {
        if (index === 0 || isSegmentBreak(points[index - 1], point)) segments.push([]);
        segments[segments.length - 1].push([point.lat, point.lon]);
    });
    return segments;
}
