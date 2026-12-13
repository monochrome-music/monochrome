import { API_ROOT, getJson } from '@/engine/api/http';

interface Contributor {
    login: string;
    avatar_url: string;
    contributions: number;
    type: string;
}

const ALIASES = ['edidealt', 'satanyahoo'];
const OWNER = 'edideaur';
const OWNER_BONUS = 300;
const CONTRIBUTORS_URL = `${API_ROOT}/default/contributors`;

export const loadContributors = async (signal: AbortSignal): Promise<Contributor[]> => {
    const raw = await getJson<Contributor[]>(CONTRIBUTORS_URL, { signal });
    if (!Array.isArray(raw)) throw new Error('Unexpected contributors response');
    const aliasTotal = raw
        .filter((user) => ALIASES.includes(user.login))
        .reduce((total, user) => total + user.contributions, 0);
    return raw
        .filter((user) => user.type !== 'Bot' && !ALIASES.includes(user.login))
        .map((user) =>
            user.login === OWNER ? { ...user, contributions: user.contributions + aliasTotal + OWNER_BONUS } : user
        )
        .sort((a, b) => b.contributions - a.contributions);
};
