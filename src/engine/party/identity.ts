import { proxiedUrl } from '../api/thirdparty';
import { i18n } from '@/i18n';
import { readJson, readString, writeJson, writeString } from '../storage/local';
import type { MemberProfile } from './types';

const GUEST_PROFILE_KEY = 'party_guest_profile';

const hostTokenKey = (partyId: string) => `party_host_token_${partyId}`;
const memberKey = (partyId: string) => `party_guest_member_${partyId}`;
const userProfileKey = (userId: string) => `party_user_profile_${userId}`;

export const avatarFor = (name: string): string =>
    proxiedUrl(`https://api.dicebear.com/9.x/identicon/svg?seed=${encodeURIComponent(name)}`);

export const nicknameProfile = (nickname: string): MemberProfile => {
    const name = nickname.trim() || i18n.t('engine.party.guest');
    return { name, avatar_url: avatarFor(name) };
};

export const getHostToken = (partyId: string): string | null => readString(hostTokenKey(partyId));
export const rememberHostToken = (partyId: string, token: string): void => writeString(hostTokenKey(partyId), token);

export const getPartyMemberId = (partyId: string): string | null => readString(memberKey(partyId));
export const rememberPartyMemberId = (partyId: string, id: string): void => writeString(memberKey(partyId), id);

export const forgetParty = (partyId: string): void => {
    writeString(hostTokenKey(partyId), null);
    writeString(memberKey(partyId), null);
};

export const generateHostToken = (): string =>
    Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, '0')).join('');

export const stableMemberId = (userId: string | null): string => {
    const key = userId ? `party_member_user_${userId}` : 'party_member_guest';
    let id = readString(key);
    if (!id) {
        id = `member_${crypto.randomUUID().replaceAll('-', '').slice(0, 18)}`;
        writeString(key, id);
    }
    return id;
};

export const getStoredProfile = (userId: string | null): MemberProfile | null => {
    const stored = readJson<MemberProfile | null>(userId ? userProfileKey(userId) : GUEST_PROFILE_KEY, null);
    return stored?.name ? stored : null;
};

export const storeProfile = (userId: string | null, profile: MemberProfile): void =>
    writeJson(userId ? userProfileKey(userId) : GUEST_PROFILE_KEY, profile);
