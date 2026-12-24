import { describe, expect, it } from 'vitest';
import { buildRoutePreview, PREVIEW_MAX_POINTS } from './routePreview';
import type { TrackPoint } from '../types/activity';

const point = (lat: number, lon: number, t: number, brk = false): TrackPoint => ({
    lat,
    lon,
    t,
    acc: 5,
    alt: null,
    ...(brk ? { brk: true as const } : {}),
});

/** A straight northbound ride, one fix per 5 seconds, about 11 m apart. */
const straightRide = (count: number): TrackPoint[] =>
    Array.from({ length: count }, (_, i) => point(-15.79 + i * 0.0001, -47.88, 1_000 + i * 5_000));

describe('buildRoutePreview', () => {
    it('returns nothing for fewer than two points', () => {
        expect(buildRoutePreview([])).toEqual([]);
        expect(buildRoutePreview([point(-15.79, -47.88, 0)])).toEqual([]);
    });

    it('returns nothing when every point is the same place', () => {
        const still = [point(-15.79, -47.88, 0), point(-15.79, -47.88, 5_000)];
        expect(buildRoutePreview(still)).toEqual([]);
    });

    it('fits the longer side into the unit square and keeps the shorter side centred', () => {
        const [segment] = buildRoutePreview(straightRide(10));
        const xs = segment.map(([x]) => x);
        const ys = segment.map(([, y]) => y);

        // Straight north-south: no horizontal extent, so x sits at the centre line.
        expect(Math.max(...xs) - Math.min(...xs)).toBe(0);
        expect(xs[0]).toBeCloseTo(0.5, 3);
        // The longer axis runs top to bottom across the full square.
        expect(Math.min(...ys)).toBeCloseTo(0, 3);
        expect(Math.max(...ys)).toBeCloseTo(1, 3);
        // North is up: the first point (southernmost) is at the bottom.
        expect(ys[0]).toBeCloseTo(1, 3);
    });

    it('keeps one polyline per continuous segment and drops single-point segments', () => {
        const points = [
            point(-15.79, -47.88, 0),
            point(-15.7901, -47.88, 5_000),
            point(-15.7902, -47.88, 10_000),
            point(-15.80, -47.88, 200_000, true), // pause, then a lone fix
            point(-15.8001, -47.88, 205_000, true),
            point(-15.8002, -47.88, 210_000),
        ];
        const preview = buildRoutePreview(points);
        expect(preview).toHaveLength(2);
        expect(preview[0].length).toBeGreaterThanOrEqual(2);
        expect(preview[1].length).toBeGreaterThanOrEqual(2);
    });

    it('caps the number of drawn points and always keeps each segment start and end', () => {
        const ride = straightRide(1_000);
        const [segment] = buildRoutePreview(ride);
        expect(segment.length).toBeLessThanOrEqual(PREVIEW_MAX_POINTS + 2);
        expect(segment.length).toBeGreaterThan(PREVIEW_MAX_POINTS / 2);
        expect(segment[0][1]).toBeCloseTo(1, 3);
        expect(segment[segment.length - 1][1]).toBeCloseTo(0, 3);
    });

    it('rounds coordinates so each thumbnail stays small when stored', () => {
        const curved = Array.from({ length: 30 }, (_, i) =>
            point(-15.79 + Math.sin(i / 4) * 0.002, -47.88 + i * 0.0001, i * 5_000));
        for (const segment of buildRoutePreview(curved)) {
            for (const [x, y] of segment) {
                expect(x).toBeGreaterThanOrEqual(0);
                expect(x).toBeLessThanOrEqual(1);
                expect(y).toBeGreaterThanOrEqual(0);
                expect(y).toBeLessThanOrEqual(1);
                expect(Math.abs(x * 1000 - Math.round(x * 1000))).toBeLessThan(1e-6);
                expect(Math.abs(y * 1000 - Math.round(y * 1000))).toBeLessThan(1e-6);
            }
        }
    });
});
