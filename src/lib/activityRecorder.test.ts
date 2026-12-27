import { describe, expect, it } from 'vitest';
import { buildActivity, elapsedMs, INITIAL_RECORDER, recorderReducer, type RecorderState } from './activityRecorder';
import type { ActivityDraft } from '../types/activity';

const fix = (t: number, lat: number, acc = 5) => ({ lat, lon: -47.93, t, acc, alt: 1000 });
const STEP = 0.000045; // ~5 m

const recording = (): RecorderState => recorderReducer(INITIAL_RECORDER, { type: 'start', id: 'a1', now: 10_000 });

describe('recorderReducer', () => {
    it('starts a recording once', () => {
        const started = recording();
        expect(started.status).toBe('recording');
        expect(started.id).toBe('a1');
        expect(started.startedAt).toBe(10_000);

        // A second start while active is ignored and returns the same object.
        expect(recorderReducer(started, { type: 'start', id: 'other', now: 99_999 })).toBe(started);
    });

    it('records accepted fixes and ignores inaccurate ones', () => {
        let state = recording();
        state = recorderReducer(state, { type: 'fix', fix: fix(11_000, -15.78) });
        state = recorderReducer(state, { type: 'fix', fix: fix(12_000, -15.78 + STEP, 80) });
        expect(state.points).toHaveLength(1);
        expect(state.lastFixAt).toBe(12_000);

        state = recorderReducer(state, { type: 'fix', fix: fix(13_000, -15.78 + STEP) });
        expect(state.points).toHaveLength(2);
        expect(state.points[0].brk).toBeUndefined();
    });

    it('ignores fixes while paused or idle', () => {
        const idle = recorderReducer(INITIAL_RECORDER, { type: 'fix', fix: fix(11_000, -15.78) });
        expect(idle).toBe(INITIAL_RECORDER);

        const paused = recorderReducer(recording(), { type: 'pause', now: 20_000 });
        expect(recorderReducer(paused, { type: 'fix', fix: fix(21_000, -15.78) })).toBe(paused);
    });

    it('starts a new segment after resume', () => {
        let state = recording();
        state = recorderReducer(state, { type: 'fix', fix: fix(11_000, -15.78) });
        state = recorderReducer(state, { type: 'pause', now: 20_000 });
        state = recorderReducer(state, { type: 'resume', now: 30_000 });
        state = recorderReducer(state, { type: 'fix', fix: fix(31_000, -15.78 + STEP) });

        expect(state.points).toHaveLength(2);
        expect(state.points[1].brk).toBe(true);
        expect(state.pausedTotalMs).toBe(10_000);
        expect(state.pendingBreak).toBe(false);
    });

    it('resume does nothing when not paused', () => {
        const state = recording();
        expect(recorderReducer(state, { type: 'resume', now: 50_000 })).toBe(state);
    });

});

describe('elapsedMs', () => {
    it('counts wall-clock time minus paused time', () => {
        let state = recording();
        expect(elapsedMs(state, 20_000)).toBe(10_000);

        state = recorderReducer(state, { type: 'pause', now: 20_000 });
        // Frozen while paused, no matter how long the pause lasts.
        expect(elapsedMs(state, 90_000)).toBe(10_000);

        state = recorderReducer(state, { type: 'resume', now: 30_000 });
        expect(elapsedMs(state, 35_000)).toBe(15_000);
    });

    it('is zero for an idle recorder', () => {
        expect(elapsedMs(INITIAL_RECORDER, 123_456)).toBe(0);
    });
});

describe('restore', () => {
    it('brings back an interrupted recording as paused and frozen at the last save', () => {
        const draft: ActivityDraft = {
            id: 'draft-1',
            status: 'recording',
            startedAt: 1_000,
            pausedTotalMs: 2_000,
            pausedSince: null,
            points: [
                { lat: -15.78, lon: -47.93, t: 5_000, acc: 5, alt: null },
                { lat: -15.78 + STEP, lon: -47.93, t: 6_000, acc: 5, alt: null },
            ],
            savedAt: 6_500,
        };

        const restored = recorderReducer(INITIAL_RECORDER, { type: 'restore', draft });
        expect(restored.status).toBe('paused');
        expect(restored.pausedSince).toBe(6_500);
        expect(restored.pendingBreak).toBe(true);
        expect(elapsedMs(restored, 999_999)).toBe(6_500 - 1_000 - 2_000);
    });
});

describe('buildActivity', () => {
    it('summarises a finished recording, ending at the moment it was paused', () => {
        let state = recording();
        state = recorderReducer(state, { type: 'fix', fix: fix(11_000, -15.78) });
        state = recorderReducer(state, { type: 'fix', fix: fix(12_000, -15.78 + STEP) });
        state = recorderReducer(state, { type: 'fix', fix: fix(13_000, -15.78 + 2 * STEP) });
        state = recorderReducer(state, { type: 'pause', now: 14_000 });

        const { summary, points } = buildActivity(state, 999_999, 'Pedalada da manhã');

        expect(summary.id).toBe('a1');
        expect(summary.title).toBe('Pedalada da manhã');
        expect(summary.endedAt).toBe(14_000);
        expect(summary.elapsedMs).toBe(4_000);
        expect(summary.pointCount).toBe(3);
        expect(summary.preview?.[0]?.length).toBeGreaterThanOrEqual(2);
        expect(points).toBe(state.points);
        expect(summary.distanceMeters).toBeGreaterThan(9.5);
        expect(summary.movingMs).toBeLessThanOrEqual(summary.elapsedMs);
        expect(summary.avgSpeedMps).toBeCloseTo(summary.distanceMeters / (summary.movingMs / 1000), 5);
    });

    it('uses the given clock when the recording is still running', () => {
        const state = recording();
        const { summary } = buildActivity(state, 25_000, 'Teste');
        expect(summary.endedAt).toBe(25_000);
        expect(summary.elapsedMs).toBe(15_000);
    });

    it('refuses to build an activity from an idle recorder', () => {
        expect(() => buildActivity(INITIAL_RECORDER, 1, 'x')).toThrow();
    });
});
