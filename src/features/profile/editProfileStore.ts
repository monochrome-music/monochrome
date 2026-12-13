import { create } from 'zustand';
import type { Profile } from '@/engine/types';

interface EditProfileState {
    profile: Profile | null;
    onSaved: ((profile: Profile) => void) | null;
}

export const useEditProfile = create<EditProfileState>()(() => ({ profile: null, onSaved: null }));

export const openEditProfile = (profile: Profile, onSaved?: (profile: Profile) => void): void =>
    useEditProfile.setState({ profile, onSaved: onSaved ?? null });

export const closeEditProfile = (): void => useEditProfile.setState({ profile: null, onSaved: null });
