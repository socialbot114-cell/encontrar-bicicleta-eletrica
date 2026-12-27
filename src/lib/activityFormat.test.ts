import { describe, expect, it } from 'vitest';
import { defaultActivityTitle, formatDurationMs, formatKm, formatSpeedKmh } from './activityFormat';
import { activityDetailHash, activityIdFromHash, ACTIVITIES_HASH, isActivityHash } from './activityRoute';

describe('formatDurationMs', () => {
    it('uses m:ss under an hour and h:mm:ss from an hour', () => {
        expect(formatDurationMs(65_000)).toBe('1:05');
        expect(formatDurationMs(3_725_000)).toBe('1:02:05');
    });

    it('clamps negative durations to zero', () => {
        expect(formatDurationMs(-5_000)).toBe('0:00');
    });
});

describe('number formatting', () => {
    it('uses the locale decimal separator', () => {
        expect(formatKm(2_664.8, 'pt')).toBe('2,7');
        expect(formatKm(2_664.8, 'en')).toBe('2.7');
        expect(formatSpeedKmh(10 / 3.6, 'pt')).toBe('10,0');
    });
});

describe('defaultActivityTitle', () => {
    const keys = (hour: number) => defaultActivityTitle(new Date(2026, 0, 1, hour, 0).getTime(), (key) => key);

    it('names the ride after the time of day it started', () => {
        expect(keys(7)).toBe('act_ride_morning');
        expect(keys(14)).toBe('act_ride_afternoon');
        expect(keys(21)).toBe('act_ride_evening');
        expect(keys(2)).toBe('act_ride_evening');
    });
});

describe('activity routes', () => {
    it('round-trips an activity id through the detail hash', () => {
        const hash = activityDetailHash('a b/c');
        expect(hash).toBe('#activity/a%20b%2Fc');
        expect(activityIdFromHash(hash)).toBe('a b/c');
    });

    it('does not treat the list screen as a detail screen', () => {
        expect(activityIdFromHash(ACTIVITIES_HASH)).toBeNull();
        expect(isActivityHash(ACTIVITIES_HASH)).toBe(true);
        expect(isActivityHash('#favorites')).toBe(false);
    });

    it('returns null for a malformed id instead of throwing', () => {
        expect(activityIdFromHash('#activity/%E0%A4%A')).toBeNull();
    });
});
