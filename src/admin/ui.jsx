import { useEffect, useState } from 'react';
import { sparkHeights } from './format.js';

// Building blocks for the admin pages. Styles live in admin.css (.adm-*).

// ---- icons (24x24 stroke icons, sized by the `size` prop) ----
function Icon({ size = 16, children, className = '' }) {
    return (
        <svg
            aria-hidden="true"
            className={className}
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {children}
        </svg>
    );
}

export const IconBack = (p) => <Icon {...p}><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></Icon>;
export const IconShield = (p) => (
    <Icon {...p}><path d="M12 3 4.5 6v6c0 4.4 3 7.6 7.5 9 4.5-1.4 7.5-4.6 7.5-9V6z" /><path d="m9 12 2 2 4-4" /></Icon>
);
export const IconOverview = (p) => (
    <Icon {...p}>
        <rect x="3" y="3" width="7" height="9" rx="1" /><rect x="14" y="3" width="7" height="5" rx="1" />
        <rect x="14" y="12" width="7" height="9" rx="1" /><rect x="3" y="16" width="7" height="5" rx="1" />
    </Icon>
);
export const IconFlag = (p) => <Icon {...p}><path d="M5 21V4" /><path d="M5 4h11l-2 4 2 4H5" /></Icon>;
export const IconRefresh = (p) => (
    <Icon {...p}><path d="M20 11a8 8 0 0 0-14.9-3" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.9 3" /><path d="M20 20v-4h-4" /></Icon>
);
export const IconAlert = (p) => <Icon {...p}><circle cx="12" cy="12" r="9" /><path d="M12 8v5" /><path d="M12 16h.01" /></Icon>;
export const IconCheck = (p) => <Icon {...p}><path d="m5 12 5 5 9-10" /></Icon>;

// ---- small pieces ----
export function Pill({ tone = 'neutral', children, title }) {
    return <span title={title} className={`adm-pill adm-pill-${tone}`}>{children}</span>;
}

const DOT_TEXT = { ok: 'ok', down: 'down', unknown: 'checking' };

export function StatusDot({ state, label }) {
    return (
        <>
            <span aria-hidden="true" className={`adm-dot adm-dot-${state}`} />
            <span className="adm-sr">{label ? `${label}: ` : ''}{DOT_TEXT[state]}</span>
        </>
    );
}

export function Skeleton({ className = '' }) {
    return <div aria-hidden="true" className={`adm-skeleton ${className}`} />;
}

export function ErrorCard({ message, onRetry }) {
    return (
        <div role="alert" className="adm-error">
            <IconAlert size={16} />
            <div>
                <p>{message}</p>
                {onRetry && <button type="button" className="adm-link" onClick={onRetry}>Retry</button>}
            </div>
        </div>
    );
}

export function EmptyState({ icon, title, body }) {
    return (
        <div className="adm-card adm-empty">
            <div className="adm-empty-icon">{icon}</div>
            <p className="adm-empty-title">{title}</p>
            {body && <p className="adm-empty-body">{body}</p>}
        </div>
    );
}

// A number with a label, an optional line under it and an optional row of
// small bars (oldest left, today right).
export function StatTile({ label, value, sub, spark, tone }) {
    return (
        <div className="adm-card adm-tile">
            <div className="adm-tile-label">{label}</div>
            <div className={`adm-tile-value ${tone ? `adm-tone-${tone}` : ''}`}>{value}</div>
            {sub && <div className="adm-tile-sub">{sub}</div>}
            {spark && (
                <div className="adm-spark" aria-hidden="true">
                    {sparkHeights(spark).map((h, i) => (
                        <div key={i} className={i === spark.length - 1 ? 'adm-spark-today' : ''} style={{ height: `${h}%` }} />
                    ))}
                </div>
            )}
        </div>
    );
}

export function LastUpdated({ at }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = setInterval(() => setNow(Date.now()), 10_000);
        return () => clearInterval(id);
    }, []);
    if (!at) return null;
    const s = Math.max(0, Math.round((Math.max(now, at) - at) / 1000));
    return <span className="adm-updated">updated {s < 60 ? `${s} s` : `${Math.floor(s / 60)} min`} ago</span>;
}

export function RefreshButton({ busy, onClick }) {
    return (
        <button type="button" className="adm-icon-button" onClick={onClick} disabled={busy} aria-label="Refresh">
            <IconRefresh size={14} className={busy ? 'adm-spin' : ''} />
        </button>
    );
}

export function PageHeader({ title, subtitle, actions, staleError, onRetry }) {
    return (
        <div className="adm-page-header">
            <div className="adm-page-header-row">
                <div>
                    <h1>{title}</h1>
                    <p>{subtitle}</p>
                </div>
                {actions && <div className="adm-page-actions">{actions}</div>}
            </div>
            {staleError && (
                <p role="alert" className="adm-stale">
                    <IconAlert size={13} />
                    Refresh failed ({staleError.message}); showing the last good data.
                    {onRetry && <button type="button" className="adm-link" onClick={onRetry}>Retry</button>}
                </p>
            )}
        </div>
    );
}

export function Segmented({ label, value, options, onChange }) {
    return (
        <div className="adm-segmented" role="group" aria-label={label}>
            {options.map((o) => (
                <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}
