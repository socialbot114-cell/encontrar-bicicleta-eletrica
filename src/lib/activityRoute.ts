/** Hash routes under /app for the activity screens (HashRouter, so they live in `location.hash`). */

export const ACTIVITIES_HASH = '#activities';
const DETAIL_PREFIX = '#activity/';

export const activityDetailHash = (id: string) => `${DETAIL_PREFIX}${encodeURIComponent(id)}`;

/** The activity id when the hash is a detail route, otherwise null. */
export function activityIdFromHash(hash: string): string | null {
    if (!hash.startsWith(DETAIL_PREFIX)) return null;
    try {
        return decodeURIComponent(hash.slice(DETAIL_PREFIX.length));
    } catch {
        return null;
    }
}

/** True for any activity screen: the list/recording screen or a detail screen. */
export const isActivityHash = (hash: string) => hash.startsWith('#activit');
