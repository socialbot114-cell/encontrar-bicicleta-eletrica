import type { TrackPoint } from '../types/activity';
import { isSegmentBreak } from './activityMetrics';

export function escapeXml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;');
}

/** GPX 1.1 with one `trkseg` per continuous piece of the route, so pauses stay visible in other apps. */
export function buildGpx(name: string, track: TrackPoint[]): string {
    const segments: TrackPoint[][] = [];
    track.forEach((point, index) => {
        if (index === 0 || isSegmentBreak(track[index - 1], point)) segments.push([]);
        segments[segments.length - 1].push(point);
    });

    const segmentXml = segments.map((segment) => {
        const points = segment.map((point) => {
            const elevation = point.alt !== null ? `<ele>${point.alt.toFixed(1)}</ele>` : '';
            return `      <trkpt lat="${point.lat.toFixed(6)}" lon="${point.lon.toFixed(6)}">${elevation}<time>${new Date(point.t).toISOString()}</time></trkpt>`;
        }).join('\n');
        return `    <trkseg>\n${points}\n    </trkseg>`;
    }).join('\n');

    const safeName = escapeXml(name);
    const startTime = track.length ? new Date(track[0].t).toISOString() : new Date(0).toISOString();

    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="CityBikes Premium" xmlns="http://www.topografix.com/GPX/1/1">',
        '  <metadata>',
        `    <name>${safeName}</name>`,
        `    <time>${startTime}</time>`,
        '  </metadata>',
        '  <trk>',
        `    <name>${safeName}</name>`,
        segmentXml,
        '  </trk>',
        '</gpx>',
        '',
    ].join('\n');
}
