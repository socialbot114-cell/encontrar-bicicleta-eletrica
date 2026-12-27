import type { ActivityDraft, ActivitySummary, TrackPoint } from '../types/activity';
import { shouldAcceptFix, summarizeTrack, type RawFix } from './activityMetrics';
import { buildRoutePreview } from './routePreview';

export type RecorderStatus = 'idle' | 'recording' | 'paused';

export interface RecorderState {
    status: RecorderStatus;
    id: string | null;
    startedAt: number | null;
    pausedTotalMs: number;
    /** Set while paused: the moment the current pause began. */
    pausedSince: number | null;
    points: TrackPoint[];
    /** The next accepted fix starts a new segment (after a pause or restore). */
    pendingBreak: boolean;
    /** Time of the last fix received from the device, even when it was filtered out. */
    lastFixAt: number | null;
}

export const INITIAL_RECORDER: RecorderState = {
    status: 'idle',
    id: null,
    startedAt: null,
    pausedTotalMs: 0,
    pausedSince: null,
    points: [],
    pendingBreak: false,
    lastFixAt: null,
};

export type RecorderAction =
    | { type: 'start'; id: string; now: number }
    | { type: 'fix'; fix: RawFix }
    | { type: 'pause'; now: number }
    | { type: 'resume'; now: number }
    | { type: 'restore'; draft: ActivityDraft };

/** Pure state machine for a recording. Returns the same object when the action does not apply. */
export function recorderReducer(state: RecorderState, action: RecorderAction): RecorderState {
    switch (action.type) {
        case 'start': {
            if (state.status !== 'idle') return state;
            return { ...INITIAL_RECORDER, status: 'recording', id: action.id, startedAt: action.now };
        }

        case 'fix': {
            if (state.status !== 'recording') return state;
            const lastFixAt = Number.isFinite(action.fix.t) ? action.fix.t : state.lastFixAt;
            const last = state.pendingBreak ? null : (state.points[state.points.length - 1] ?? null);
            if (!shouldAcceptFix(last, action.fix)) return { ...state, lastFixAt };

            const point: TrackPoint = {
                lat: action.fix.lat,
                lon: action.fix.lon,
                t: action.fix.t,
                acc: action.fix.acc,
                alt: action.fix.alt,
            };
            if (state.pendingBreak) point.brk = true;
            return { ...state, points: [...state.points, point], pendingBreak: false, lastFixAt };
        }

        case 'pause': {
            if (state.status !== 'recording') return state;
            return { ...state, status: 'paused', pausedSince: action.now, pendingBreak: true };
        }

        case 'resume': {
            if (state.status !== 'paused' || state.pausedSince === null) return state;
            return {
                ...state,
                status: 'recording',
                pausedTotalMs: state.pausedTotalMs + Math.max(0, action.now - state.pausedSince),
                pausedSince: null,
                pendingBreak: true,
            };
        }

        case 'restore': {
            const { draft } = action;
            const last = draft.points[draft.points.length - 1];
            // The app was killed while recording: we only know the route up to the last save,
            // so the restored recording starts paused at that moment and the user decides what next.
            const pausedSince = draft.status === 'paused' && draft.pausedSince !== null ? draft.pausedSince : draft.savedAt;
            return {
                status: 'paused',
                id: draft.id,
                startedAt: draft.startedAt,
                pausedTotalMs: draft.pausedTotalMs,
                pausedSince,
                points: draft.points,
                pendingBreak: true,
                lastFixAt: last ? last.t : null,
            };
        }
    }
}

/** Active time: wall clock from start, minus paused time. Frozen while paused. */
export function elapsedMs(state: RecorderState, now: number): number {
    if (state.startedAt === null) return 0;
    const end = state.status === 'paused' && state.pausedSince !== null ? state.pausedSince : now;
    return Math.max(0, end - state.startedAt - state.pausedTotalMs);
}

/** Builds the stored summary for a recording. The recording must not be idle. */
export function buildActivity(
    state: RecorderState,
    now: number,
    title: string,
): { summary: ActivitySummary; points: TrackPoint[] } {
    if (!state.id || state.startedAt === null) throw new Error('No active recording to finish');

    const endedAt = state.status === 'paused' && state.pausedSince !== null ? state.pausedSince : now;
    const elapsed = Math.max(0, endedAt - state.startedAt - state.pausedTotalMs);
    const totals = summarizeTrack(state.points);
    const movingMs = Math.min(totals.movingMs, elapsed);
    const avgSpeedMps = movingMs > 0 ? totals.distanceMeters / (movingMs / 1000) : 0;

    return {
        summary: {
            id: state.id,
            title,
            startedAt: state.startedAt,
            endedAt,
            elapsedMs: elapsed,
            movingMs,
            distanceMeters: totals.distanceMeters,
            avgSpeedMps,
            maxSpeedMps: totals.maxSpeedMps,
            pointCount: state.points.length,
            preview: buildRoutePreview(state.points),
        },
        points: state.points,
    };
}
