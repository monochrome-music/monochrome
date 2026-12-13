import { isUsernameTaken } from '@/engine/accounts/profile';
import { useQuery } from '@/features/shared';
import { useDebounced } from './useDebounced';

export type UsernameCheck = 'empty' | 'invalid' | 'checking' | 'available' | 'taken' | 'unchanged' | 'error';

const PATTERN = /^[A-Za-z0-9_.-]+$/;

export function useUsernameCheck(value: string, original: string): UsernameCheck {
    const name = value.trim();
    const settled = useDebounced(name, 400);
    const needsCheck = !!name && PATTERN.test(name) && name.toLowerCase() !== original.toLowerCase();
    const query = useQuery(needsCheck && settled === name ? `username-taken:${name.toLowerCase()}` : null, () =>
        isUsernameTaken(name)
    );
    if (!name) return 'empty';
    if (!PATTERN.test(name)) return 'invalid';
    if (!needsCheck) return 'unchanged';
    if (query.error) return 'error';
    if (settled !== name || query.data === undefined) return 'checking';
    return query.data ? 'taken' : 'available';
}
