import { describe, expect, it } from 'vitest';
import {
    BREAK_GAP_MS,
    currentSpeedMps,
    haversineMeters,
    MAX_FIX_ACCURACY_M,
    shouldAcceptFix,
    splitSegments,
    summarizeTrack,
} from './activityMetrics';
import type { TrackPoint } from '../types/activity';

// 0.000045° of latitude is ~5 m everywhere on Earth; at 1 s spacing that is 5 m/s (18 km/h).
const STEP_DEG = 0.000045;
const BASE_LAT = -15.78;
const BASE_LON = -47.93;

const point = (index: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
    lat: BASE_LAT + index * STEP_DEG,
    lon: BASE_LON,
    t: 1_000_000 + index * 1000,
    acc: 5,
    alt: null,
    ...overrides,
});

describe('haversineMeters', () => {
    it('measures one degree of latitude as about 111.2 km', () => {
        expect(haversineMeters(0, 0, 1, 0)).toBeGreaterThan(111_100);
        expect(haversineMeters(0, 0, 1, 0)).toBeLessThan(111_300);
    });

    it('returns zero for identical coordinates', () => {
        expect(haversineMeters(BASE_LAT, BASE_LON, BASE_LAT, BASE_LON)).toBe(0);
    });
});

describe('shouldAcceptFix', () => {
    const fix = (overrides: Partial<{ lat: number; lon: number; t: number; acc: number; alt: number | null }> = {}) => ({
        lat: BASE_LAT,
        lon: BASE_LON,
        t: 5_000,
        acc: 5,
        alt: null,
        ...overrides,
    });

    it('accepts the first fix of a segment', () => {
        expect(shouldAcceptFix(null, fix())).toBe(true);
    });

    it('rejects fixes that are too inaccurate', () => {
        expect(shouldAcceptFix(null, fix({ acc: MAX_FIX_ACCURACY_M + 1 }))).toBe(false);
        expect(shouldAcceptFix(null, fix({ acc: Number.NaN }))).toBe(false);
    });

    it('rejects non-finite coordinates and timestamps', () => {
        expect(shouldAcceptFix(null, fix({ lat: Number.NaN }))).toBe(false);
        expect(shouldAcceptFix(null, fix({ t: Number.POSITIVE_INFINITY }))).toBe(false);
    });

    it('drops GPS jitter while stopped', () => {
        const last = point(0);
        // ~1 m away, 2 s later: jitter, not movement.
        const jitter = fix({ lat: last.lat + 0.000009, t: last.t + 2000 });
        expect(shouldAcceptFix(last, jitter)).toBe(false);
    });

    it('keeps a point while stopped once the keep-alive interval has passed', () => {
        const last = point(0);
        const later = fix({ lat: last.lat + 0.000009, t: last.t + 16_000 });
        expect(shouldAcceptFix(last, later)).toBe(true);
    });

    it('rejects a GPS jump faster than any bicycle could travel', () => {
        const last = point(0);
        // ~1.1 km in one second.
        const jump = fix({ lat: last.lat + 0.01, t: last.t + 1000 });
        expect(shouldAcceptFix(last, jump)).toBe(false);
    });

    it('rejects out-of-order timestamps', () => {
        const last = point(3);
        expect(shouldAcceptFix(last, fix({ lat: last.lat + STEP_DEG, t: last.t - 1000 }))).toBe(false);
    });
});

describe('summarizeTrack', () => {
    it('sums distance and moving time for a steady ride', () => {
        const track = [point(0), point(1), point(2), point(3)];
        const totals = summarizeTrack(track);

        expect(totals.distanceMeters).toBeGreaterThan(14.5);
        expect(totals.distanceMeters).toBeLessThan(15.5);
        expect(totals.movingMs).toBe(3000);
    });

    it('measures top speed over a window of at least five seconds', () => {
        // 3 s of data is too short for a top-speed window.
        expect(summarizeTrack([point(0), point(1), point(2), point(3)]).maxSpeedMps).toBe(0);
        // 7 s of steady 5 m/s riding gives a top speed of about 5 m/s.
        const longer = [0, 1, 2, 3, 4, 5, 6].map((i) => point(i));
        expect(summarizeTrack(longer).maxSpeedMps).toBeCloseTo(5, 0);
    });

    it('does not report a jitter spike as top speed', () => {
        // Two fixes 0.5 s apart, 5 m apart: 10 m/s fix-to-fix, but only a 1 s burst.
        // Measured over a 5 s window the ride is steady at 5 m/s.
        const steady = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => point(i));
        const spiky = [...steady.slice(0, 5), point(4, { t: point(4).t + 500, lat: point(4).lat + STEP_DEG }), ...steady.slice(5)];
        expect(summarizeTrack(spiky).maxSpeedMps).toBeLessThan(6.5);
    });

    it('does not connect a point across a pause', () => {
        const track = [point(0), point(1), point(2, { brk: true, t: point(1).t + 60_000 })];
        const totals = summarizeTrack(track);

        // Only the first segment (point 0 to point 1) counts.
        expect(totals.distanceMeters).toBeGreaterThan(4.5);
        expect(totals.distanceMeters).toBeLessThan(5.5);
        expect(totals.movingMs).toBe(1000);
    });

    it('treats a long silence as a break', () => {
        const track = [point(0), point(1, { t: point(0).t + BREAK_GAP_MS + 1 })];
        expect(summarizeTrack(track).distanceMeters).toBe(0);
    });

    it('does not count time as moving while stopped', () => {
        const stopped = [point(0), point(0, { t: point(0).t + 5000 }), point(0, { t: point(0).t + 10_000 })];
        const totals = summarizeTrack(stopped);
        expect(totals.movingMs).toBe(0);
        expect(totals.distanceMeters).toBe(0);
    });

    it('returns zeros for an empty or single-point track', () => {
        expect(summarizeTrack([])).toEqual({ distanceMeters: 0, movingMs: 0, maxSpeedMps: 0 });
        expect(summarizeTrack([point(0)])).toEqual({ distanceMeters: 0, movingMs: 0, maxSpeedMps: 0 });
    });
});

describe('currentSpeedMps', () => {
    it('reports the recent speed over the window', () => {
        const track = [point(0), point(1), point(2), point(3), point(4)];
        const now = track[track.length - 1].t + 500;
        expect(currentSpeedMps(track, now)).toBeCloseTo(5, 0);
    });

    it('returns zero when the last fix is stale', () => {
        const track = [point(0), point(1)];
        expect(currentSpeedMps(track, track[1].t + 60_000)).toBe(0);
    });

    it('does not mix speed across a pause', () => {
        const track = [point(0), point(1), point(2, { brk: true, t: point(1).t + 1000 })];
        expect(currentSpeedMps(track, track[2].t)).toBe(0);
    });
});

describe('splitSegments', () => {
    it('splits the route at breaks and keeps coordinates', () => {
        const track = [point(0), point(1), point(2, { brk: true }), point(3)];
        const segments = splitSegments(track);

        expect(segments).toHaveLength(2);
        expect(segments[0]).toEqual([[track[0].lat, track[0].lon], [track[1].lat, track[1].lon]]);
        expect(segments[1]).toHaveLength(2);
    });

    it('returns no segments for an empty track', () => {
        expect(splitSegments([])).toEqual([]);
    });
});
