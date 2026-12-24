import type { ActivityDraft, ActivitySummary, TrackPoint } from '../types/activity';

/**
 * On-device storage for activities. Summaries, GPS tracks and the unfinished draft live in
 * separate object stores so the history list never loads every point.
 * Nothing here is sent to a server.
 */

const DB_NAME = 'citybikes-activities';
const DB_VERSION = 1;
const ACTIVITIES = 'activities';
const TRACKS = 'tracks';
const DRAFTS = 'drafts';

interface TrackRecord {
    id: string;
    points: TrackPoint[];
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
    if (!dbPromise) {
        dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
            if (typeof indexedDB === 'undefined') {
                reject(new Error('IndexedDB is not available'));
                return;
            }
            const request = indexedDB.open(DB_NAME, DB_VERSION);
            request.onupgradeneeded = () => {
                const db = request.result;
                for (const name of [ACTIVITIES, TRACKS, DRAFTS]) {
                    if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
                }
            };
            request.onsuccess = () => {
                const db = request.result;
                db.onversionchange = () => {
                    db.close();
                    dbPromise = null;
                };
                resolve(db);
            };
            request.onerror = () => reject(request.error ?? new Error('Could not open activity storage'));
            request.onblocked = () => reject(new Error('Activity storage is blocked by another tab'));
        });
        // Allow a retry on the next call if opening failed.
        dbPromise.catch(() => {
            dbPromise = null;
        });
    }
    return dbPromise;
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('Storage request failed'));
    });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
    return new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error ?? new Error('Storage transaction failed'));
        tx.onabort = () => reject(tx.error ?? new Error('Storage transaction aborted'));
    });
}

export async function listActivities(): Promise<ActivitySummary[]> {
    const db = await openDatabase();
    const tx = db.transaction(ACTIVITIES, 'readonly');
    const all = await requestResult(tx.objectStore(ACTIVITIES).getAll() as IDBRequest<ActivitySummary[]>);
    return all.sort((a, b) => b.startedAt - a.startedAt);
}

export async function loadTrack(id: string): Promise<TrackPoint[] | null> {
    const db = await openDatabase();
    const tx = db.transaction(TRACKS, 'readonly');
    const record = await requestResult(tx.objectStore(TRACKS).get(id) as IDBRequest<TrackRecord | undefined>);
    return record ? record.points : null;
}

/** Stores a finished activity and removes its draft in one transaction. */
export async function saveActivity(summary: ActivitySummary, points: TrackPoint[]): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([ACTIVITIES, TRACKS, DRAFTS], 'readwrite');
    tx.objectStore(ACTIVITIES).put(summary);
    const track: TrackRecord = { id: summary.id, points };
    tx.objectStore(TRACKS).put(track);
    tx.objectStore(DRAFTS).delete(summary.id);
    await transactionDone(tx);
}

export async function renameActivity(id: string, title: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(ACTIVITIES, 'readwrite');
    const store = tx.objectStore(ACTIVITIES);
    const request = store.get(id) as IDBRequest<ActivitySummary | undefined>;
    request.onsuccess = () => {
        if (request.result) store.put({ ...request.result, title });
    };
    await transactionDone(tx);
}

export async function deleteActivity(id: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction([ACTIVITIES, TRACKS], 'readwrite');
    tx.objectStore(ACTIVITIES).delete(id);
    tx.objectStore(TRACKS).delete(id);
    await transactionDone(tx);
}

export async function saveDraft(draft: ActivityDraft): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(DRAFTS, 'readwrite');
    tx.objectStore(DRAFTS).put(draft);
    await transactionDone(tx);
}

export async function loadDraft(): Promise<ActivityDraft | null> {
    const db = await openDatabase();
    const tx = db.transaction(DRAFTS, 'readonly');
    const drafts = await requestResult(tx.objectStore(DRAFTS).getAll() as IDBRequest<ActivityDraft[]>);
    return drafts[0] ?? null;
}

export async function clearDraft(id: string): Promise<void> {
    const db = await openDatabase();
    const tx = db.transaction(DRAFTS, 'readwrite');
    tx.objectStore(DRAFTS).delete(id);
    await transactionDone(tx);
}
