import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    buildActivity,
    elapsedMs,
    INITIAL_RECORDER,
    recorderReducer,
    type RecorderAction,
    type RecorderState,
} from '../lib/activityRecorder';
import { currentSpeedMps, summarizeTrack, type TrackTotals } from '../lib/activityMetrics';
import * as store from '../lib/activityStore';
import {
    requestLocationPermission,
    requestNotificationPermission,
    watchLocation,
    type GpsFix,
    type LocationErrorKind,
    type LocationPermission,
} from '../lib/geolocation';
import { defaultActivityTitle } from '../lib/activityFormat';
import type { ActivityDraft, ActivitySummary } from '../types/activity';

/** Unfinished routes are written at most this often, so a killed app loses at most this much. */
const DRAFT_SAVE_INTERVAL_MS = 10_000;

/** `approximate` and `denied` both stop a recording from starting; the screen explains which. */
type GpsError = LocationPermission | 'unavailable' | null;

interface ActivityContextValue {
    state: RecorderState;
    /** Ticks once a second while recording. */
    now: number;
    elapsedMs: number;
    totals: TrackTotals;
    avgSpeedMps: number;
    currentSpeedMps: number;
    gpsError: GpsError;
    /** An unfinished route was found at launch and is waiting for a decision. */
    restoredDraft: boolean;
    activities: ActivitySummary[] | null;
    activitiesError: boolean;
    storageError: boolean;
    startRecording: () => Promise<void>;
    pauseRecording: () => void;
    resumeRecording: () => void;
    /** Saves the recording and returns its id, or null when saving failed (the recording is kept). */
    finishRecording: () => Promise<string | null>;
    discardRecording: () => Promise<void>;
    refreshActivities: () => Promise<void>;
    renameActivity: (id: string, title: string) => Promise<void>;
    removeActivity: (id: string) => Promise<void>;
}

const ActivityContext = createContext<ActivityContextValue | undefined>(undefined);

function createActivityId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function toDraft(state: RecorderState): ActivityDraft | null {
    if (state.status === 'idle' || !state.id || state.startedAt === null) return null;
    return {
        id: state.id,
        status: state.status,
        startedAt: state.startedAt,
        pausedTotalMs: state.pausedTotalMs,
        pausedSince: state.pausedSince,
        points: state.points,
        savedAt: Date.now(),
    };
}

export const ActivityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { t } = useTranslation();
    const [state, setState] = useState<RecorderState>(INITIAL_RECORDER);
    const stateRef = useRef<RecorderState>(INITIAL_RECORDER);
    const lastDraftSaveRef = useRef(0);
    const [now, setNow] = useState(() => Date.now());
    const [gpsError, setGpsError] = useState<GpsError>(null);
    const [restoredDraft, setRestoredDraft] = useState(false);
    const [activities, setActivities] = useState<ActivitySummary[] | null>(null);
    const [activitiesError, setActivitiesError] = useState(false);
    const [storageError, setStorageError] = useState(false);

    // The reducer runs synchronously against the ref so back-to-back events (a fix right after a
    // pause) never work from a stale state.
    const commit = useCallback((next: RecorderState) => {
        stateRef.current = next;
        setState(next);
    }, []);

    const dispatch = useCallback((action: RecorderAction): RecorderState => {
        const previous = stateRef.current;
        const next = recorderReducer(previous, action);
        if (next !== previous) commit(next);
        return next;
    }, [commit]);

    const persistDraft = useCallback((snapshot: RecorderState) => {
        const draft = toDraft(snapshot);
        if (!draft) return;
        lastDraftSaveRef.current = Date.now();
        store.saveDraft(draft)
            .then(() => setStorageError(false))
            .catch(() => setStorageError(true));
    }, []);

    // Trailing-edge throttle: when a fix arrives inside the throttle window, a save is scheduled for
    // the end of the window instead of being dropped. Otherwise a burst of fixes followed by silence
    // would never reach storage.
    const pendingSaveRef = useRef<number | null>(null);
    const cancelPendingSave = useCallback(() => {
        if (pendingSaveRef.current !== null) {
            window.clearTimeout(pendingSaveRef.current);
            pendingSaveRef.current = null;
        }
    }, []);
    const scheduleDraftSave = useCallback(() => {
        if (pendingSaveRef.current !== null) return;
        const wait = Math.max(0, lastDraftSaveRef.current + DRAFT_SAVE_INTERVAL_MS - Date.now());
        pendingSaveRef.current = window.setTimeout(() => {
            pendingSaveRef.current = null;
            persistDraft(stateRef.current);
        }, wait);
    }, [persistDraft]);

    // Never leave a draft write scheduled after the provider unmounts.
    useEffect(() => () => cancelPendingSave(), [cancelPendingSave]);

    const refreshActivities = useCallback(async () => {
        try {
            setActivities(await store.listActivities());
            setActivitiesError(false);
        } catch {
            setActivitiesError(true);
            setActivities((previous) => previous ?? []);
        }
    }, []);

    // Load history and look for a route the app was killed in the middle of.
    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const list = await store.listActivities();
                if (!cancelled) {
                    setActivities(list);
                    setActivitiesError(false);
                }
            } catch {
                if (!cancelled) {
                    setActivitiesError(true);
                    setActivities((previous) => previous ?? []);
                }
            }
            try {
                const draft = await store.loadDraft();
                if (cancelled || !draft || stateRef.current.status !== 'idle') return;
                commit(recorderReducer(stateRef.current, { type: 'restore', draft }));
                setRestoredDraft(true);
            } catch {
                if (!cancelled) setStorageError(true);
            }
        };
        void load();
        return () => {
            cancelled = true;
        };
    }, [commit]);

    const status = state.status;

    // Clock for the on-screen timer.
    useEffect(() => {
        if (status !== 'recording') return;
        const timer = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(timer);
    }, [status]);

    // GPS stream: only while recording. Pausing or leaving the app stops it.
    useEffect(() => {
        if (status !== 'recording') return;
        let cancelled = false;
        let stop: (() => Promise<void>) | null = null;

        const onFix = (fix: GpsFix) => {
            setGpsError(null);
            const previous = stateRef.current;
            const next = dispatch({
                type: 'fix',
                fix: { lat: fix.latitude, lon: fix.longitude, t: fix.timestamp, acc: fix.accuracy, alt: fix.altitude },
            });
            const acceptedNewPoint = next.points.length !== previous.points.length;
            if (!acceptedNewPoint) return;
            if (Date.now() - lastDraftSaveRef.current >= DRAFT_SAVE_INTERVAL_MS) {
                cancelPendingSave();
                persistDraft(next);
            } else {
                scheduleDraftSave();
            }
        };

        const onError = (kind: LocationErrorKind) => setGpsError(kind);

        watchLocation(onFix, onError, { title: t('act_bg_title'), message: t('act_bg_message') })
            .then((stopWatch) => {
                if (cancelled) void stopWatch();
                else stop = stopWatch;
            })
            .catch(() => {
                if (!cancelled) setGpsError('unavailable');
            });

        return () => {
            cancelled = true;
            if (stop) void stop();
        };
    }, [status, t, dispatch, persistDraft, cancelPendingSave, scheduleDraftSave]);

    // Keep the screen awake while recording so the WebView keeps receiving fixes.
    useEffect(() => {
        if (status !== 'recording') return;
        type WakeLockSentinelLike = { release: () => Promise<void> };
        type WakeLockLike = { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        const wakeLock = (navigator as Navigator & { wakeLock?: WakeLockLike }).wakeLock;
        if (!wakeLock) return;

        let sentinel: WakeLockSentinelLike | null = null;
        let active = true;
        const acquire = () => {
            if (document.visibilityState !== 'visible') return;
            wakeLock.request('screen')
                .then((lock) => {
                    if (active) sentinel = lock;
                    else void lock.release();
                })
                .catch(() => undefined);
        };
        const onVisibility = () => {
            if (document.visibilityState === 'visible') acquire();
        };

        acquire();
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            active = false;
            document.removeEventListener('visibilitychange', onVisibility);
            if (sentinel) void sentinel.release().catch(() => undefined);
        };
    }, [status]);

    // When the app goes to the background the OS may kill it; write the route out right away.
    useEffect(() => {
        const onHidden = () => {
            if (document.visibilityState === 'hidden' && stateRef.current.status !== 'idle') {
                cancelPendingSave();
                persistDraft(stateRef.current);
            }
        };
        document.addEventListener('visibilitychange', onHidden);
        return () => document.removeEventListener('visibilitychange', onHidden);
    }, [persistDraft, cancelPendingSave]);

    const startRecording = useCallback(async () => {
        if (stateRef.current.status !== 'idle') return;
        setGpsError(null);
        const permission = await requestLocationPermission().catch((): LocationPermission => 'denied');
        if (permission !== 'granted') {
            setGpsError(permission);
            return;
        }
        // Recording works without it, but the user then cannot see the background notification.
        await requestNotificationPermission();
        if (stateRef.current.status !== 'idle') return;
        const started = Date.now();
        setRestoredDraft(false);
        setNow(started);
        const next = dispatch({ type: 'start', id: createActivityId(), now: started });
        persistDraft(next);
    }, [dispatch, persistDraft]);

    const pauseRecording = useCallback(() => {
        const next = dispatch({ type: 'pause', now: Date.now() });
        cancelPendingSave();
        persistDraft(next);
    }, [dispatch, persistDraft, cancelPendingSave]);

    const resumeRecording = useCallback(() => {
        setRestoredDraft(false);
        const next = dispatch({ type: 'resume', now: Date.now() });
        persistDraft(next);
    }, [dispatch, persistDraft]);

    const finishRecording = useCallback(async (): Promise<string | null> => {
        if (stateRef.current.status === 'idle') return null;
        cancelPendingSave();
        // Pause first: stops the GPS stream so the saved track cannot change while it is written.
        const paused = dispatch({ type: 'pause', now: Date.now() });
        const built = buildActivity(paused, Date.now(), defaultActivityTitle(paused.startedAt ?? Date.now(), (key) => t(key)));
        try {
            await store.saveActivity(built.summary, built.points);
            setStorageError(false);
        } catch {
            // Keep the recording (paused) and write its latest route, so a kill before the next try loses nothing.
            setStorageError(true);
            persistDraft(paused);
            return null;
        }
        commit(INITIAL_RECORDER);
        setRestoredDraft(false);
        setGpsError(null);
        void refreshActivities();
        return built.summary.id;
    }, [dispatch, commit, refreshActivities, persistDraft, t, cancelPendingSave]);

    const discardRecording = useCallback(async () => {
        const id = stateRef.current.id;
        cancelPendingSave();
        commit(INITIAL_RECORDER);
        setRestoredDraft(false);
        setGpsError(null);
        if (!id) return;
        try {
            await store.clearDraft(id);
        } catch {
            setStorageError(true);
        }
    }, [commit, cancelPendingSave]);

    const renameActivity = useCallback(async (id: string, title: string) => {
        await store.renameActivity(id, title);
        await refreshActivities();
    }, [refreshActivities]);

    const removeActivity = useCallback(async (id: string) => {
        await store.deleteActivity(id);
        await refreshActivities();
    }, [refreshActivities]);

    const totals = useMemo(() => summarizeTrack(state.points), [state.points]);
    const avgSpeedMps = totals.movingMs > 0 ? totals.distanceMeters / (totals.movingMs / 1000) : 0;
    const liveSpeed = state.status === 'recording' ? currentSpeedMps(state.points, now) : 0;
    const elapsed = elapsedMs(state, now);

    const value = useMemo<ActivityContextValue>(() => ({
        state,
        now,
        elapsedMs: elapsed,
        totals,
        avgSpeedMps,
        currentSpeedMps: liveSpeed,
        gpsError,
        restoredDraft,
        activities,
        activitiesError,
        storageError,
        startRecording,
        pauseRecording,
        resumeRecording,
        finishRecording,
        discardRecording,
        refreshActivities,
        renameActivity,
        removeActivity,
    }), [
        state, now, elapsed, totals, avgSpeedMps, liveSpeed, gpsError, restoredDraft, activities,
        activitiesError, storageError, startRecording, pauseRecording, resumeRecording,
        finishRecording, discardRecording, refreshActivities, renameActivity, removeActivity,
    ]);

    return <ActivityContext.Provider value={value}>{children}</ActivityContext.Provider>;
};

export const useActivities = () => {
    const context = useContext(ActivityContext);
    if (!context) throw new Error('useActivities must be used within ActivityProvider');
    return context;
};
