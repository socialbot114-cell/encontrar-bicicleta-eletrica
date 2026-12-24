import { useLocation } from 'react-router-dom';
import { ActivitiesView } from './ActivitiesView';
import { ActivityDetailView } from './ActivityDetailView';
import { activityIdFromHash } from '../../lib/activityRoute';

/** Hash routes under /app: `#activities` (history and recording) and `#activity/<id>` (one activity). */
export const ActivityScreen = () => {
    const { hash } = useLocation();
    const detailId = activityIdFromHash(hash);

    return (
        <div className="absolute inset-0 overflow-y-auto overscroll-contain bg-slate-50 dark:bg-[#0B0F19]">
            {detailId !== null
                ? <ActivityDetailView key={hash} id={detailId} />
                : <ActivitiesView />}
        </div>
    );
};
