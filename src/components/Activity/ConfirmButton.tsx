import { useEffect, useState } from 'react';

interface ConfirmButtonProps {
    label: string;
    confirmLabel: string;
    cancelLabel: string;
    onConfirm: () => void | Promise<void>;
    className?: string;
    confirmClassName?: string;
    disabled?: boolean;
}

/** Two-tap confirmation. Avoids `window.confirm`, which WebViews do not always show. */
export const ConfirmButton = ({ label, confirmLabel, cancelLabel, onConfirm, className = '', confirmClassName = '', disabled }: ConfirmButtonProps) => {
    const [armed, setArmed] = useState(false);

    useEffect(() => {
        if (!armed) return;
        const timer = window.setTimeout(() => setArmed(false), 4000);
        return () => window.clearTimeout(timer);
    }, [armed]);

    if (!armed) {
        return (
            <button type="button" disabled={disabled} onClick={() => setArmed(true)} className={className}>
                {label}
            </button>
        );
    }

    return (
        <span className="inline-flex flex-wrap items-center gap-2">
            <button
                type="button"
                disabled={disabled}
                onClick={() => {
                    setArmed(false);
                    void onConfirm();
                }}
                className={confirmClassName}
            >
                {confirmLabel}
            </button>
            <button type="button" onClick={() => setArmed(false)} className={className}>
                {cancelLabel}
            </button>
        </span>
    );
};
