import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';

// 'checking' | 'yes' | 'no' for the signed-in user. This only decides what
// the page shows; the database checks again on every admin call.
export function useIsAdmin(currentUser) {
    const userId = currentUser?.id ?? null;
    const [answer, setAnswer] = useState({ userId: null, admin: false });

    useEffect(() => {
        if (!userId) return undefined;
        let stale = false;
        supabase.rpc('is_admin').then(({ data, error }) => {
            if (!stale) setAnswer({ userId, admin: !error && data === true });
        });
        return () => {
            stale = true;
        };
    }, [userId]);

    if (!userId) return 'no';
    if (answer.userId !== userId) return 'checking';
    return answer.admin ? 'yes' : 'no';
}
