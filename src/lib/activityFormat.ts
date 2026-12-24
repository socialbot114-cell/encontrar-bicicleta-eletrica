/** `h:mm:ss` from an hour, otherwise `m:ss`. Negative input is clamped to zero. */
export function formatDurationMs(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (value: number) => String(value).padStart(2, '0');
    return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`;
}

export function formatKm(meters: number, locale: string): string {
    return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(meters / 1000);
}

export function formatSpeedKmh(mps: number, locale: string): string {
    return new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(mps * 3.6);
}

export function formatActivityDate(timestamp: number, locale: string): string {
    return new Intl.DateTimeFormat(locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(timestamp));
}

/** Strava-style automatic name from the time of day the activity started. */
export function defaultActivityTitle(startedAt: number, translate: (key: string) => string): string {
    const hour = new Date(startedAt).getHours();
    if (hour >= 5 && hour < 12) return translate('act_ride_morning');
    if (hour >= 12 && hour < 18) return translate('act_ride_afternoon');
    return translate('act_ride_evening');
}
