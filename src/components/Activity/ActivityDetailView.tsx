import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { ArrowLeft, Download, Pencil, Share2 } from 'lucide-react';
import { useActivities } from '../../context/ActivityContext';
import { loadTrack } from '../../lib/activityStore';
import { buildGpx } from '../../lib/gpx';
import { formatActivityDate, formatDurationMs, formatKm, formatSpeedKmh } from '../../lib/activityFormat';
import { ACTIVITIES_HASH } from '../../lib/activityRoute';
import type { TrackPoint } from '../../types/activity';
import { TrackMap } from './TrackMap';
import { ConfirmButton } from './ConfirmButton';
import { StatTile } from './StatTile';

interface ActivityDetailViewProps {
    id: string;
}

/** Mounted with `key={id}` by the parent, so switching activities starts from a clean state. */
export const ActivityDetailView = ({ id }: ActivityDetailViewProps) => {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const locale = i18n.resolvedLanguage ?? i18n.language;
    const { activities, renameActivity, removeActivity } = useActivities();
    const [points, setPoints] = useState<TrackPoint[] | null>(null);
    const [editing, setEditing] = useState(false);
    const [titleInput, setTitleInput] = useState('');
    const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);

    const summary = activities?.find((item) => item.id === id) ?? null;
    const canExportGpx = !Capacitor.isNativePlatform();

    useEffect(() => {
        let cancelled = false;
        loadTrack(id)
            .then((track) => {
                if (!cancelled) setPoints(track ?? []);
            })
            .catch(() => {
                if (!cancelled) setPoints([]);
            });
        return () => {
            cancelled = true;
        };
    }, [id]);

    const layout = 'mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 p-6';

    if (activities !== null && !summary) {
        return (
            <section className={layout}>
                <BackLink />
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300" role="alert">{t('act_not_found')}</p>
            </section>
        );
    }

    if (!summary || points === null) {
        return (
            <section className={layout}>
                <BackLink />
                <p className="text-sm text-slate-500 dark:text-slate-400" role="status">{t('act_loading')}</p>
            </section>
        );
    }

    const saveTitle = async () => {
        const next = titleInput.trim();
        if (!next) return;
        try {
            await renameActivity(summary.id, next);
            setEditing(false);
        } catch {
            setNotice({ text: t('act_action_error'), error: true });
        }
    };

    const share = async () => {
        const text = t('act_share_text', {
            title: summary.title,
            distance: formatKm(summary.distanceMeters, locale),
            time: formatDurationMs(summary.movingMs),
            speed: formatSpeedKmh(summary.avgSpeedMps, locale),
        });
        const { value: canShare } = await Share.canShare().catch(() => ({ value: false }));
        if (canShare) {
            // Closing the share sheet rejects too; that is the user's choice, not an error.
            await Share.share({ title: summary.title, text, dialogTitle: t('act_share') }).catch(() => undefined);
            return;
        }
        if (!navigator.clipboard) return;
        try {
            await navigator.clipboard.writeText(text);
            setNotice({ text: t('act_share_copied'), error: false });
        } catch {
            setNotice({ text: t('act_action_error'), error: true });
        }
    };

    const exportGpx = () => {
        const gpx = buildGpx(summary.title, points);
        const blob = new Blob([gpx], { type: 'application/gpx+xml' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `citybikes-${new Date(summary.startedAt).toISOString().slice(0, 10)}-${summary.id.slice(0, 6)}.gpx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const remove = async () => {
        try {
            await removeActivity(summary.id);
            navigate(`/app${ACTIVITIES_HASH}`);
        } catch {
            setNotice({ text: t('act_action_error'), error: true });
        }
    };

    const distance = { label: t('act_stat_distance'), value: formatKm(summary.distanceMeters, locale), unit: 'km' };
    const figures = [
        { label: t('act_stat_elapsed'), value: formatDurationMs(summary.elapsedMs), unit: '' },
        { label: t('act_stat_moving'), value: formatDurationMs(summary.movingMs), unit: '' },
        { label: t('act_stat_avg'), value: formatSpeedKmh(summary.avgSpeedMps, locale), unit: 'km/h' },
        { label: t('act_stat_max'), value: formatSpeedKmh(summary.maxSpeedMps, locale), unit: 'km/h' },
    ];

    return (
        <section aria-labelledby="activity-title" className="mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 p-4 pb-[calc(96px+env(safe-area-inset-bottom))] md:p-8 md:pb-10">
            <BackLink />

            <header>
                {editing ? (
                    <form
                        className="flex items-center gap-2"
                        onSubmit={(event) => {
                            event.preventDefault();
                            void saveTitle();
                        }}
                    >
                        <label className="sr-only" htmlFor="activity-title-input">{t('act_title_label')}</label>
                        <input
                            id="activity-title-input"
                            value={titleInput}
                            maxLength={80}
                            onChange={(event) => setTitleInput(event.target.value)}
                            autoFocus
                            className="min-h-11 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-lg font-black text-slate-900 focus:border-emerald-500 focus:outline-none dark:border-white/15 dark:bg-slate-900 dark:text-white"
                        />
                        <button type="submit" className="min-h-11 rounded-xl bg-emerald-600 px-4 text-sm font-black text-white hover:bg-emerald-700">
                            {t('act_save')}
                        </button>
                    </form>
                ) : (
                    <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                            <h1 id="activity-title" className="truncate text-2xl font-black tracking-tight text-slate-950 dark:text-white sm:text-3xl">
                                {summary.title}
                            </h1>
                            <p className="mt-1 text-sm font-bold text-slate-500 dark:text-slate-400">{formatActivityDate(summary.startedAt, locale)}</p>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setTitleInput(summary.title);
                                setEditing(true);
                            }}
                            aria-label={t('act_rename')}
                            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white/80 text-slate-600 hover:text-emerald-700 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-300"
                        >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                        </button>
                    </div>
                )}
            </header>

            {points.length > 1 ? (
                <TrackMap points={points} mode="overview" className="relative h-[42vh] min-h-[260px] rounded-3xl border border-slate-200 shadow-sm dark:border-white/10" />
            ) : (
                <p className="rounded-2xl border border-dashed border-slate-300 p-4 text-sm text-slate-500 dark:border-white/15 dark:text-slate-400">
                    {t('act_no_track')}
                </p>
            )}

            <dl className="grid grid-cols-2 gap-2">
                <StatTile hero className="col-span-2" {...distance} />
                {figures.map((stat) => <StatTile key={stat.label} {...stat} />)}
            </dl>

            <div className="flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    onClick={() => void share()}
                    className="flex min-h-11 items-center gap-2 rounded-xl bg-emerald-600 px-4 text-sm font-black text-white shadow-md shadow-emerald-600/20 hover:bg-emerald-700"
                >
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    {t('act_share')}
                </button>
                {canExportGpx && (
                    <button
                        type="button"
                        onClick={exportGpx}
                        disabled={points.length === 0}
                        className="flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white/80 px-4 text-sm font-black text-slate-700 hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50 dark:border-white/10 dark:bg-white/[0.06] dark:text-slate-200"
                    >
                        <Download className="h-4 w-4" aria-hidden="true" />
                        {t('act_export_gpx')}
                    </button>
                )}
                <ConfirmButton
                    label={t('act_delete')}
                    confirmLabel={t('act_delete_confirm')}
                    cancelLabel={t('act_cancel')}
                    onConfirm={remove}
                    className="min-h-11 rounded-xl px-3 text-sm font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white"
                    confirmClassName="min-h-11 rounded-xl bg-rose-600 px-4 text-sm font-black text-white"
                />
            </div>

            {notice && (
                <p
                    className={`text-xs font-bold ${notice.error ? 'text-rose-700 dark:text-rose-300' : 'text-emerald-700 dark:text-emerald-300'}`}
                    role={notice.error ? 'alert' : 'status'}
                >
                    {notice.text}
                </p>
            )}
        </section>
    );
};

const BackLink = () => {
    const { t } = useTranslation();
    return (
        <Link
            to={`/app${ACTIVITIES_HASH}`}
            className="-ml-2 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl px-2 text-sm font-black text-slate-600 hover:text-emerald-700 dark:text-slate-300 dark:hover:text-emerald-300"
        >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('act_back')}
        </Link>
    );
};
