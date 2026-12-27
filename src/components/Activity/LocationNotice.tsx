import { Capacitor } from '@capacitor/core';
import { useTranslation } from 'react-i18next';
import { openLocationSettings } from '../../lib/geolocation';

interface LocationNoticeProps {
    message: string;
}

/** Explains a location problem. On phones it also offers the system settings page, where access is changed. */
export const LocationNotice = ({ message }: LocationNoticeProps) => {
    const { t } = useTranslation();
    return (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300">
            <span className="min-w-0">{message}</span>
            {Capacitor.isNativePlatform() && (
                <button
                    type="button"
                    onClick={() => void openLocationSettings()}
                    className="min-h-9 rounded-lg bg-rose-600 px-3 text-xs font-black text-white hover:bg-rose-700"
                >
                    {t('act_open_settings')}
                </button>
            )}
        </div>
    );
};
