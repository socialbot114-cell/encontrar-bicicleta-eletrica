import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { ChevronRight, Play, Route, Sparkles } from 'lucide-react';
import { useActivities } from '../../context/ActivityContext';
import { formatActivityDate, formatDurationMs, formatKm, formatSpeedKmh } from '../../lib/activityFormat';
import { activityDetailHash } from '../../lib/activityRoute';
import type { ActivitySummary, RoutePreview } from '../../types/activity';
import { RecordingView } from './RecordingView';
import { LocationNotice } from './LocationNotice';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Shown once, before the first native recording, because background location needs an explanation. */
const BACKGROUND_DISCLOSURE_KEY = 'citybikes.backgroundRecordingDisclosure';

function hasSeenBackgroundDisclosure(): boolean {
    try {
        return localStorage.getItem(BACKGROUND_DISCLOSURE_KEY) === '1';
    } catch {
        return false;
    }
}

function markBackgroundDisclosureSeen(): void {
    try {
        localStorage.setItem(BACKGROUND_DISCLOSURE_KEY, '1');
    } catch {
        // Storage unavailable: the explanation simply shows again next time.
    }
}

const sumTotals = (items: ActivitySummary[]) => items.reduce(
    (acc, item) => ({
        distanceMeters: acc.distanceMeters + item.distanceMeters,
        movingMs: acc.movingMs + item.movingMs,
        count: acc.count + 1,
    }),
    { distanceMeters: 0, movingMs: 0, count: 0 },
);

export const ActivitiesView = () => {
    const { t, i18n } = useTranslation();
    const locale = i18n.resolvedLanguage ?? i18n.language;
    const { state, startRecording, activities, activitiesError, gpsError } = useActivities();
    // Captured once on mount: the window stays fixed while the screen is open.
    const [weekStart] = useState(() => Date.now() - WEEK_MS);
    const [starting, setStarting] = useState(false);
    const [explainingBackground, setExplainingBackground] = useState(false);

    // While a recording exists (even a paused one restored after a crash) it takes over the screen.
    if (state.status !== 'idle') return <RecordingView />;

    const list = activities ?? [];
    const week = sumTotals(list.filter((item) => item.startedAt >= weekStart));
    const all = sumTotals(list);

    const start = async () => {
        if (Capacitor.isNativePlatform() && !hasSeenBackgroundDisclosure()) {
            setExplainingBackground(true);
            return;
        }
        setStarting(true);
        await startRecording();
        setStarting(false);
    };

    const acceptBackground = async () => {
        markBackgroundDisclosureSeen();
        setExplainingBackground(false);
        await start();
    };

    return (
        <section aria-labelledby="activities-title" className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-5 p-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:p-8 md:pb-10">
            <header className="flex items-start justify-between gap-4">
                <div>
                    <div className="mb-2 flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">
                        <Route className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('nav_activity')}
                    </div>
                    <h1 id="activities-title" className="text-2xl font-black tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                        {t('act_title')}
                    </h1>
                    <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('act_subtitle')}</p>
                </div>
            </header>

            <div className="flex flex-col gap-2">
                <button
                    type="button"
                    onClick={() => void start()}
                    disabled={starting}
                    className="flex min-h-14 items-center justify-center gap-3 rounded-2xl bg-emerald-600 px-5 text-base font-black text-white shadow-lg shadow-emerald-600/25 transition hover:-translate-y-0.5 hover:bg-emerald-700 disabled:opacity-60"
                >
                    <Play className="h-5 w-5 fill-current" aria-hidden="true" />
                    {t('act_start')}
                </button>
                {explainingBackground && (
                    <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-4 dark:border-emerald-400/30 dark:bg-emerald-500/10">
                        <h2 className="text-sm font-black text-emerald-900 dark:text-emerald-100">{t('act_bg_disclosure_title')}</h2>
                        <p className="mt-1 text-xs leading-relaxed text-emerald-900/80 dark:text-emerald-100/80">{t('act_bg_disclosure_body')}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => void acceptBackground()}
                                className="min-h-11 rounded-xl bg-emerald-600 px-4 text-sm font-black text-white hover:bg-emerald-700"
                            >
                                {t('act_bg_disclosure_accept')}
                            </button>
                            <button
                                type="button"
                                onClick={() => setExplainingBackground(false)}
                                className="min-h-11 rounded-xl px-4 text-sm font-bold text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                            >
                                {t('act_bg_disclosure_later')}
                            </button>
                        </div>
                    </div>
                )}
                {gpsError === 'denied' && <LocationNotice message={t('act_gps_denied')} />}
                {gpsError === 'approximate' && <LocationNotice message={t('act_gps_approximate')} />}
            </div>

            <div className="grid grid-cols-2 gap-2">
                <TotalsCard
                    heading={t('act_totals_week')}
                    count={week.count}
                    distanceMeters={week.distanceMeters}
                    movingMs={week.movingMs}
                    locale={locale}
                    countLabel={t('act_total_count')}
                    timeLabel={t('act_stat_moving')}
                />
                <TotalsCard
                    heading={t('act_totals_all')}
                    count={all.count}
                    distanceMeters={all.distanceMeters}
                    movingMs={all.movingMs}
                    locale={locale}
                    countLabel={t('act_total_count')}
                    timeLabel={t('act_stat_moving')}
                />
            </div>

            <div>
                <h2 className="mb-3 text-xs font-black uppercase tracking-widest text-slate-500 dark:text-slate-400">{t('act_history')}</h2>

                {activitiesError && (
                    <p className="mb-3 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200" role="alert">
                        {t('act_storage_error')}
                    </p>
                )}

                {activities === null && (
                    <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{t('act_loading')}</p>
                )}

                {activities !== null && list.length === 0 && (
                    <div className="flex items-start gap-3 rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                        <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                        <div>
                            <p className="font-black text-slate-700 dark:text-slate-200">{t('act_empty_title')}</p>
                            <p className="mt-1 text-xs leading-relaxed">{t('act_empty_body')}</p>
                        </div>
                    </div>
                )}

                <ul className="flex flex-col gap-2">
                    {list.map((item) => (
                        <li key={item.id}>
                            <Link
                                to={`/app${activityDetailHash(item.id)}`}
                                className="group flex min-h-16 items-center gap-3.5 rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md dark:border-white/10 dark:bg-white/[0.06] dark:hover:border-emerald-400/40"
                            >
                                <RouteThumb preview={item.preview} />
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-extrabold text-slate-900 dark:text-white">{item.title}</span>
                                    <span className="mt-0.5 block truncate text-[11px] font-bold text-slate-500 dark:text-slate-400">
                                        {formatActivityDate(item.startedAt, locale)}
                                    </span>
                                    <span className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-bold tabular-nums text-slate-700 dark:text-slate-200">
                                        <span>{formatKm(item.distanceMeters, locale)} km</span>
                                        <span>{formatDurationMs(item.movingMs)}</span>
                                        <span>{formatSpeedKmh(item.avgSpeedMps, locale)} km/h</span>
                                    </span>
                                </span>
                                <ChevronRight className="h-5 w-5 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-emerald-500" aria-hidden="true" />
                            </Link>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
};

interface TotalsCardProps {
    heading: string;
    count: number;
    distanceMeters: number;
    movingMs: number;
    locale: string;
    countLabel: string;
    timeLabel: string;
}

/** Route sketch for a history row. Activities saved before sketches existed show the generic icon. */
const RouteThumb = ({ preview }: { preview?: RoutePreview }) => {
    const frame = 'flex h-14 w-14 shrink-0 items-center justify-center rounded-xl';
    if (!preview || preview.length === 0) {
        return (
            <span className={`${frame} bg-emerald-500/10 text-emerald-600 dark:text-emerald-400`} aria-hidden="true">
                <Route className="h-6 w-6" />
            </span>
        );
    }
    const d = preview.map((segment) => `M${segment.map(([x, y]) => `${x} ${y}`).join(' L')}`).join(' ');
    return (
        <span className={`${frame} bg-slate-100 dark:bg-white/[0.08]`} aria-hidden="true">
            <svg viewBox="-0.1 -0.1 1.2 1.2" className="h-11 w-11 overflow-visible text-emerald-600 dark:text-emerald-400">
                <path d={d} fill="none" stroke="currentColor" strokeWidth={0.07} strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        </span>
    );
};

const TotalsCard = ({ heading, count, distanceMeters, movingMs, locale, countLabel, timeLabel }: TotalsCardProps) => (
    <div className="rounded-2xl border border-slate-200/80 bg-white/80 p-3 shadow-sm dark:border-white/10 dark:bg-white/[0.06]">
        <p className="text-[10px] font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">{heading}</p>
        <p className="mt-2 text-lg font-black tabular-nums text-slate-900 dark:text-white">
            {formatKm(distanceMeters, locale)} <span className="text-xs font-bold text-slate-500 dark:text-slate-400">km</span>
        </p>
        <dl className="mt-1 space-y-0.5 text-[11px] font-bold text-slate-500 dark:text-slate-400">
            <div className="flex justify-between gap-2"><dt>{timeLabel}</dt><dd className="tabular-nums text-slate-700 dark:text-slate-200">{formatDurationMs(movingMs)}</dd></div>
            <div className="flex justify-between gap-2"><dt>{countLabel}</dt><dd className="tabular-nums text-slate-700 dark:text-slate-200">{count}</dd></div>
        </dl>
    </div>
);
