import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Pause, Play, Square, AlertTriangle, Satellite } from 'lucide-react';
import { useActivities } from '../../context/ActivityContext';
import { formatDurationMs, formatKm, formatSpeedKmh } from '../../lib/activityFormat';
import { activityDetailHash } from '../../lib/activityRoute';
import { TrackMap } from './TrackMap';
import { ConfirmButton } from './ConfirmButton';
import { StatTile } from './StatTile';
import { LocationNotice } from './LocationNotice';

const SIGNAL_LOST_MS = 20_000;

export const RecordingView = () => {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const locale = i18n.resolvedLanguage ?? i18n.language;
    const {
        state, now, elapsedMs, totals, avgSpeedMps, currentSpeedMps, gpsError, restoredDraft,
        pauseRecording, resumeRecording, finishRecording, discardRecording, storageError,
    } = useActivities();
    const [finishing, setFinishing] = useState(false);
    const [finishFailed, setFinishFailed] = useState(false);

    const paused = state.status === 'paused';
    const last = state.points[state.points.length - 1];
    const fixAge = state.lastFixAt !== null ? now - state.lastFixAt : null;
    const signalLost = !paused && fixAge !== null && fixAge > SIGNAL_LOST_MS;

    const signal = (() => {
        if (gpsError === 'denied') return { tone: 'error', text: t('act_gps_denied') };
        if (gpsError === 'unavailable') return { tone: 'error', text: t('act_gps_unavailable') };
        if (paused) return { tone: 'muted', text: t('act_gps_paused') };
        if (fixAge === null) return { tone: 'muted', text: t('act_gps_waiting') };
        if (signalLost) return { tone: 'warn', text: t('act_gps_lost') };
        if (last) return { tone: 'ok', text: t('act_gps_ok', { accuracy: Math.round(last.acc) }) };
        // Fixes arrive but none is precise enough to keep yet.
        return { tone: 'warn', text: t('act_gps_weak') };
    })();

    const signalClass = {
        error: 'text-rose-600 dark:text-rose-400',
        warn: 'text-amber-600 dark:text-amber-400',
        ok: 'text-emerald-600 dark:text-emerald-400',
        muted: 'text-slate-500 dark:text-slate-400',
    }[signal.tone];

    const finish = async () => {
        setFinishing(true);
        setFinishFailed(false);
        const id = await finishRecording();
        setFinishing(false);
        if (id) navigate(`/app${activityDetailHash(id)}`);
        else setFinishFailed(true);
    };

    const stats = [
        { label: t('act_stat_distance'), value: formatKm(totals.distanceMeters, locale), unit: 'km' },
        { label: t('act_stat_moving'), value: formatDurationMs(Math.min(totals.movingMs, elapsedMs)), unit: '' },
        { label: t('act_stat_current'), value: formatSpeedKmh(currentSpeedMps, locale), unit: 'km/h' },
        { label: t('act_stat_avg'), value: formatSpeedKmh(avgSpeedMps, locale), unit: 'km/h' },
    ];

    return (
        <section aria-label={t('act_recording')} className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 p-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-8">
            <div className="flex items-center justify-between gap-3">
                <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-[11px] font-black uppercase tracking-wider ${paused ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300' : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'}`}>
                    <span className={`h-2 w-2 rounded-full ${paused ? 'bg-amber-500' : 'animate-pulse bg-rose-500'}`} aria-hidden="true" />
                    {paused ? t('act_paused') : t('act_recording')}
                </span>
                <span className={`inline-flex min-w-0 items-center gap-1.5 text-xs font-bold ${signalClass}`} role="status">
                    {signal.tone === 'warn' || signal.tone === 'error'
                        ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        : <Satellite className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                    <span className="truncate">{signal.text}</span>
                </span>
            </div>

            {gpsError === 'denied' && <LocationNotice message={t('act_gps_denied')} />}

            {restoredDraft && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100" role="alert">
                    <p className="font-black">{t('act_restored_title')}</p>
                    <p className="mt-1 text-xs leading-relaxed">{t('act_restored_body')}</p>
                </div>
            )}

            <p className="text-center font-black tabular-nums tracking-tight text-slate-950 dark:text-white" style={{ fontSize: 'clamp(2.75rem, 14vw, 4.5rem)', lineHeight: 1 }}>
                {formatDurationMs(elapsedMs)}
            </p>

            <TrackMap points={state.points} mode="live" className="relative min-h-[220px] flex-1 rounded-3xl border border-slate-200 shadow-sm dark:border-white/10" />

            <dl className="grid grid-cols-2 gap-2">
                {stats.map((stat) => <StatTile key={stat.label} {...stat} />)}
            </dl>

            <div className="grid grid-cols-2 gap-3">
                {paused ? (
                    <button
                        type="button"
                        onClick={resumeRecording}
                        className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-600 px-4 text-sm font-black text-white shadow-lg shadow-emerald-600/20 transition hover:bg-emerald-700 active:scale-[0.99]"
                    >
                        <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                        {t('act_resume')}
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={pauseRecording}
                        className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-amber-500 px-4 text-sm font-black text-white shadow-lg shadow-amber-500/20 transition hover:bg-amber-600 active:scale-[0.99]"
                    >
                        <Pause className="h-5 w-5 fill-current" aria-hidden="true" />
                        {t('act_pause')}
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => void finish()}
                    disabled={finishing}
                    className="flex min-h-14 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 text-sm font-black text-white shadow-lg transition hover:bg-slate-800 disabled:opacity-60 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200"
                >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                    {t('act_finish')}
                </button>
            </div>

            <div className="flex flex-col items-center gap-1 text-center text-sm">
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {Capacitor.isNativePlatform() ? t('act_bg_hint') : t('act_keep_open')}
                </p>
                <ConfirmButton
                    label={t('act_discard')}
                    confirmLabel={t('act_discard_confirm')}
                    cancelLabel={t('act_cancel')}
                    onConfirm={discardRecording}
                    className="min-h-11 rounded-xl px-3 font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    confirmClassName="min-h-11 rounded-xl bg-rose-600 px-3 font-black text-white"
                />
            </div>

            {(finishFailed || storageError) && (
                <p className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300" role="alert">
                    {t('act_save_error')}
                </p>
            )}
        </section>
    );
};
