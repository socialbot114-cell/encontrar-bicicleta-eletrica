import { Link, useLocation } from 'react-router-dom';
import { Compass, Moon, Route, Star, ShieldCheck, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from 'react-i18next';
import { useCityBikes } from '../context/CityBikesContext';
import { useActivities } from '../context/ActivityContext';
import { formatDurationMs } from '../lib/activityFormat';
import { ACTIVITIES_HASH, isActivityHash } from '../lib/activityRoute';

export const MobileBottomNav = () => {
    const { t } = useTranslation();
    const location = useLocation();
    const { clearSelection } = useCityBikes();
    const { theme, toggleTheme } = useTheme();
    const { state: recorder, elapsedMs } = useActivities();
    const recording = recorder.status !== 'idle';
    const ThemeIcon = theme === 'dark' ? Sun : Moon;
    const isFavorites = location.pathname === '/app' && location.hash === '#favorites';
    const isActivities = location.pathname === '/app' && isActivityHash(location.hash);
    const isMap = location.pathname === '/app' && !isFavorites && !isActivities;

    return (
        <nav aria-label={t('mobile_navigation')} className="mobile-bottom-nav md:hidden">
            <Link to="/app" onClick={clearSelection} aria-current={isMap ? 'page' : undefined} className={`mobile-nav-item ${isMap ? 'mobile-nav-item-active' : ''}`}>
                <Compass aria-hidden="true" className="h-5 w-5" />
                <span>{t('nav_map', 'Map')}</span>
            </Link>
            <Link
                to={`/app${ACTIVITIES_HASH}`}
                onClick={clearSelection}
                aria-current={isActivities ? 'page' : undefined}
                aria-label={recording ? `${t('nav_activity')} · ${t(recorder.status === 'paused' ? 'act_paused' : 'act_recording')} ${formatDurationMs(elapsedMs)}` : undefined}
                className={`mobile-nav-item ${isActivities ? 'mobile-nav-item-active' : ''}`}
            >
                <span className="relative">
                    <Route aria-hidden="true" className="h-5 w-5" />
                    {recording && (
                        <span
                            aria-hidden="true"
                            className={`absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-900 ${recorder.status === 'paused' ? 'bg-amber-400' : 'animate-pulse bg-rose-500'}`}
                        />
                    )}
                </span>
                <span className={recording ? 'tabular-nums text-rose-600 dark:text-rose-400' : undefined}>
                    {recording ? formatDurationMs(elapsedMs) : t('nav_activity')}
                </span>
            </Link>
            <button type="button" onClick={toggleTheme} aria-label={t('toggle_theme')} className="mobile-nav-item">
                <ThemeIcon aria-hidden="true" className="h-5 w-5" />
                <span>{t('nav_theme', 'Theme')}</span>
            </button>
            <Link to="/app#favorites" onClick={clearSelection} aria-current={isFavorites ? 'page' : undefined} className={`mobile-nav-item ${isFavorites ? 'mobile-nav-item-active' : ''}`}>
                <Star aria-hidden="true" className="h-5 w-5" />
                <span>{t('nav_favorites', 'Favorites')}</span>
            </Link>
            <Link to="/privacy" aria-current={location.pathname === '/privacy' ? 'page' : undefined} className={`mobile-nav-item ${location.pathname === '/privacy' ? 'mobile-nav-item-active' : ''}`}>
                <ShieldCheck aria-hidden="true" className="h-5 w-5" />
                <span>{t('nav_privacy', 'Privacy')}</span>
            </Link>
        </nav>
    );
};
