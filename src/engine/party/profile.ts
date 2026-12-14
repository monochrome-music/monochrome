import { i18n } from '@/i18n';
import type { Profile } from '../types';
import { avatarFor, getPartyMemberId, getStoredProfile } from './identity';
import type { MemberProfile } from './types';

export type JoinPrompt = { kind: 'none' } | { kind: 'confirm' } | { kind: 'nickname'; suggested: string };

const profileName = (profile: Profile | null): string =>
    profile?.displayName?.trim() || profile?.username?.trim() || '';

export const defaultPartyName = (profile: Profile | null): string => {
    const owner = profileName(profile);
    return owner ? i18n.t('engine.party.defaultName', { owner }) : i18n.t('engine.party.defaultNameAnonymous');
};

export const joinPromptFor = (partyId: string, userId: string | null, profile: Profile | null): JoinPrompt => {
    if (getPartyMemberId(partyId)) return { kind: 'none' };
    if (userId && profileName(profile)) return { kind: 'confirm' };
    return { kind: 'nickname', suggested: getStoredProfile(userId)?.name ?? '' };
};

export const resolveMemberProfile = (userId: string | null, profile: Profile | null): MemberProfile => {
    if (userId) {
        const name = profileName(profile);
        if (name) return { name, avatar_url: profile?.avatarUrl || avatarFor(name) };
        const member = i18n.t('engine.party.member');
        return getStoredProfile(userId) ?? { name: member, avatar_url: profile?.avatarUrl || avatarFor(member) };
    }
    const guest = i18n.t('engine.party.guest');
    return getStoredProfile(null) ?? { name: guest, avatar_url: avatarFor(guest) };
};
