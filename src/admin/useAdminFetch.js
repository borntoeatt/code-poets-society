import { useCallback, useEffect, useRef, useState } from 'react';

// Loads once on mount and again on refresh(). A failed refresh keeps the last
// good data and reports the error next to it.
export function useAdminFetch(fetcher) {
    const [state, setState] = useState({ data: null, error: null, at: null, busy: true });
    const latest = useRef(0);

    const load = useCallback(() => {
        const id = ++latest.current;
        fetcher().then(
            (data) => {
                if (id === latest.current) setState({ data, error: null, at: Date.now(), busy: false });
            },
            (error) => {
                if (id === latest.current) setState((s) => ({ ...s, error, busy: false }));
            },
        );
    }, [fetcher]);

    useEffect(() => {
        load();
        return () => {
            latest.current += 1; // drop a response that arrives after unmount
        };
    }, [load]);

    const refresh = useCallback(() => {
        setState((s) => ({ ...s, busy: true }));
        load();
    }, [load]);

    return { ...state, loading: state.busy && state.data === null && state.error === null, refresh };
}
