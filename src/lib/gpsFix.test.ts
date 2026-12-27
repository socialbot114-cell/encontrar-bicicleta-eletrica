import { describe, expect, it } from 'vitest';
import { classifyLocationError, toGpsFix } from './gpsFix';

describe('toGpsFix', () => {
    it('maps a complete reading and keeps its device time', () => {
        expect(toGpsFix({ latitude: -15.79, longitude: -47.88, accuracy: 6, altitude: 1010, time: 1_000 }, 9_999)).toEqual({
            latitude: -15.79,
            longitude: -47.88,
            accuracy: 6,
            altitude: 1010,
            timestamp: 1_000,
        });
    });

    it('falls back to the current time when the device gives none', () => {
        expect(toGpsFix({ latitude: 1, longitude: 2, accuracy: 5, time: null }, 42)?.timestamp).toBe(42);
        expect(toGpsFix({ latitude: 1, longitude: 2, accuracy: 5 }, 42)?.timestamp).toBe(42);
    });

    it('treats a missing altitude as null, not zero', () => {
        expect(toGpsFix({ latitude: 1, longitude: 2, accuracy: 5, altitude: null }, 0)?.altitude).toBeNull();
        expect(toGpsFix({ latitude: 1, longitude: 2, accuracy: 5 }, 0)?.altitude).toBeNull();
    });

    it('drops readings without a position', () => {
        expect(toGpsFix(undefined, 0)).toBeNull();
        expect(toGpsFix(null, 0)).toBeNull();
        expect(toGpsFix({ latitude: Number.NaN, longitude: 2, accuracy: 5 }, 0)).toBeNull();
        expect(toGpsFix({ latitude: 1, longitude: Number.POSITIVE_INFINITY, accuracy: 5 }, 0)).toBeNull();
    });

    it('drops readings the recorder could not judge, because they have no accuracy', () => {
        expect(toGpsFix({ latitude: 1, longitude: 2, accuracy: null }, 0)).toBeNull();
        expect(toGpsFix({ latitude: 1, longitude: 2 }, 0)).toBeNull();
    });
});

describe('classifyLocationError', () => {
    it('reads a web permission refusal as denied', () => {
        expect(classifyLocationError({ code: 1 })).toBe('denied');
    });

    it('reads the background plugin refusal as denied', () => {
        expect(classifyLocationError({ code: 'NOT_AUTHORIZED' })).toBe('denied');
    });

    it('treats timeouts and other failures as unavailable', () => {
        expect(classifyLocationError({ code: 2 })).toBe('unavailable');
        expect(classifyLocationError({ code: 3 })).toBe('unavailable');
        expect(classifyLocationError(new Error('boom'))).toBe('unavailable');
        expect(classifyLocationError(undefined)).toBe('unavailable');
        expect(classifyLocationError(null)).toBe('unavailable');
    });
});
