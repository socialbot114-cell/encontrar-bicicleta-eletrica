/** A single accepted GPS fix. Times are epoch milliseconds. */
export interface TrackPoint {
    lat: number;
    lon: number;
    t: number;
    /** Horizontal accuracy in metres as reported by the device. */
    acc: number;
    alt: number | null;
    /** Set on the first point after a pause or a recording restart: it starts a new segment. */
    brk?: true;
}

/**
 * Route sketch for list thumbnails: one polyline per continuous segment, in a unit square
 * (the longer side spans 0..1, so the shape keeps its proportions).
 */
export type RoutePreview = [number, number][][];

/** Summary stored for each finished activity (the list only loads these). */
export interface ActivitySummary {
    id: string;
    title: string;
    startedAt: number;
    endedAt: number;
    /** Wall-clock time from start to end, minus paused time. */
    elapsedMs: number;
    /** Time spent above the moving threshold. */
    movingMs: number;
    distanceMeters: number;
    avgSpeedMps: number;
    maxSpeedMps: number;
    pointCount: number;
    /** Absent on activities saved before thumbnails existed. */
    preview?: RoutePreview;
}

/** Unfinished recording persisted so a killed app can recover the route. */
export interface ActivityDraft {
    id: string;
    status: 'recording' | 'paused';
    startedAt: number;
    pausedTotalMs: number;
    pausedSince: number | null;
    points: TrackPoint[];
    /** When the draft was written; the last moment we know the app was alive. */
    savedAt: number;
}
