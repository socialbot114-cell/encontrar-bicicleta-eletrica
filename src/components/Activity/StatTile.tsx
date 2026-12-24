interface StatTileProps {
    label: string;
    value: string;
    unit?: string;
    /** Headline figure: larger type, more padding. Callers usually span it across the grid. */
    hero?: boolean;
    className?: string;
}

/** One labelled figure inside a `<dl>` stats grid. */
export const StatTile = ({ label, value, unit, hero = false, className = '' }: StatTileProps) => (
    <div className={`rounded-2xl border border-slate-200/80 bg-white/80 dark:border-white/10 dark:bg-white/[0.06] ${hero ? 'p-4' : 'p-3'} ${className}`}>
        <dt className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">{label}</dt>
        <dd className={`mt-1 font-black tabular-nums text-slate-900 dark:text-white ${hero ? 'text-4xl' : 'text-xl'}`}>
            {value}
            {unit && <span className={`ml-1 font-bold text-slate-500 dark:text-slate-400 ${hero ? 'text-base' : 'text-xs'}`}>{unit}</span>}
        </dd>
    </div>
);
