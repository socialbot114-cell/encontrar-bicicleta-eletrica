/** A GPS reading in the shape the recorder expects. Times are epoch milliseconds. */
export interface GpsFix {
    latitude: number;
    longitude: number;
    accuracy: number;
    altitude: number | null;
    timestamp: number;
}

/** A location from the web API or from the background plugin, before normalising. */
export interface RawLocation {
    latitude: number;
    longitude: number;
    accuracy?: number | null;
    altitude?: number | null;
    time?: number | null;
}

export type LocationErrorKind = 'denied' | 'unavailable';

/**
 * Normalises a raw reading. Returns null when there is no usable position or no accuracy:
 * the recorder cannot judge such a fix, so it is treated as no fix at all.
 */
export function toGpsFix(raw: RawLocation | null | undefined, now: number): GpsFix | null {
    if (!raw) return null;
    if (!Number.isFinite(raw.latitude) || !Number.isFinite(raw.longitude)) return null;
    if (typeof raw.accuracy !== 'number' || !Number.isFinite(raw.accuracy)) return null;
    return {
        latitude: raw.latitude,
        longitude: raw.longitude,
        accuracy: raw.accuracy,
        altitude: typeof raw.altitude === 'number' && Number.isFinite(raw.altitude) ? raw.altitude : null,
        timestamp: typeof raw.time === 'number' && Number.isFinite(raw.time) ? raw.time : now,
    };
}

/**
 * Web `GeolocationPositionError` code 1 and the plugin's `NOT_AUTHORIZED` both mean the user said no.
 * Everything else (timeouts, no signal, services off) is `unavailable`.
 */
export function classifyLocationError(error: unknown): LocationErrorKind {
    const code = (error as { code?: unknown } | null | undefined)?.code;
    return code === 1 || code === 'NOT_AUTHORIZED' ? 'denied' : 'unavailable';
}
