import { describe, expect, it } from 'vitest';
import { buildGpx, escapeXml } from './gpx';
import type { TrackPoint } from '../types/activity';

const p = (t: number, overrides: Partial<TrackPoint> = {}): TrackPoint => ({
    lat: -15.78,
    lon: -47.93,
    t,
    acc: 5,
    alt: null,
    ...overrides,
});

describe('escapeXml', () => {
    it('escapes the characters that are special in XML', () => {
        expect(escapeXml(`Rota "A" & <B> 'C'`)).toBe('Rota &quot;A&quot; &amp; &lt;B&gt; &apos;C&apos;');
    });
});

describe('buildGpx', () => {
    it('writes one trkseg per continuous part of the route', () => {
        const gpx = buildGpx('Teste', [p(0), p(1000), p(2000, { brk: true }), p(3000)]);
        expect(gpx.match(/<trkseg>/g)).toHaveLength(2);
        expect(gpx.match(/<trkpt /g)).toHaveLength(4);
    });

    it('includes coordinates, ISO times and elevation when known', () => {
        const gpx = buildGpx('Teste', [p(Date.UTC(2026, 0, 2, 10, 0, 0), { alt: 1012.34 })]);
        expect(gpx).toContain('<trkpt lat="-15.780000" lon="-47.930000">');
        expect(gpx).toContain('<ele>1012.3</ele>');
        expect(gpx).toContain('<time>2026-01-02T10:00:00.000Z</time>');
    });

    it('omits elevation when the device did not report it', () => {
        const gpx = buildGpx('Teste', [p(0)]);
        expect(gpx).not.toContain('<ele>');
    });

    it('escapes the activity name', () => {
        const gpx = buildGpx('Ride <5> & friends', [p(0)]);
        expect(gpx).toContain('<name>Ride &lt;5&gt; &amp; friends</name>');
        expect(gpx).not.toContain('Ride <5>');
    });

    it('produces a valid document with no points', () => {
        const gpx = buildGpx('Vazio', []);
        expect(gpx).toContain('<gpx version="1.1"');
        expect(gpx).not.toContain('<trkseg>');
        expect(gpx.trim().endsWith('</gpx>')).toBe(true);
    });
});
