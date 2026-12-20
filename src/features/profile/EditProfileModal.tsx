import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { updateProfile } from '@/engine/accounts/profile';
import type { Profile } from '@/engine/types';
import { invalidateQuery } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { i18n } from '@/i18n';
import { useAuth } from '@/stores/auth';
import { Button, Field, Input, Modal, Switch, Textarea, toast } from '@/ui';
import { closeEditProfile, useEditProfile } from './editProfileStore';
import styles from './EditProfile.module.css';
import { FavoriteAlbumsField } from './FavoriteAlbumsField';
import { StatusField } from './StatusField';
import { UsernameField } from './UsernameField';
import { useUsernameCheck, type UsernameCheck } from './useUsernameCheck';

const URL_PLACEHOLDER = 'https://';

const BLOCKING = new Set<UsernameCheck>(['empty', 'invalid', 'taken', 'checking']);

type SetField = <K extends keyof Profile>(key: K, value: Profile[K]) => void;

interface TextFieldProps {
    label: string;
    value: string;
    url?: boolean;
    onChange: (value: string) => void;
}

function TextField({ label, value, url, onChange }: TextFieldProps) {
    const id = useId();
    return (
        <Field label={label} htmlFor={id}>
            <Input
                id={id}
                type={url ? 'url' : undefined}
                placeholder={url ? URL_PLACEHOLDER : undefined}
                value={value}
                onChange={(event) => onChange(event.target.value)}
            />
        </Field>
    );
}

function AboutField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <Field label={t('account.profile.fields.about')} htmlFor={id}>
            <Textarea id={id} rows={3} value={value} onChange={(event) => onChange(event.target.value)} />
        </Field>
    );
}

function PrivacyToggle({
    label,
    shown,
    onChange,
}: {
    label: string;
    shown: boolean;
    onChange: (shown: boolean) => void;
}) {
    return (
        <label className={styles.toggle}>
            {label}
            <Switch checked={shown} onCheckedChange={onChange} />
        </label>
    );
}

function ProfileFields({ draft, check, set }: { draft: Profile; check: UsernameCheck; set: SetField }) {
    const { t } = useTranslation();
    const setPrivacy = (key: keyof Profile['privacy'], shown: boolean) =>
        set('privacy', { ...draft.privacy, [key]: shown ? 'public' : 'private' });

    return (
        <div className={styles.form}>
            <div className={styles.row}>
                <UsernameField value={draft.username} check={check} onChange={(value) => set('username', value)} />
                <TextField
                    label={t('account.profile.fields.displayName')}
                    value={draft.displayName}
                    onChange={(value) => set('displayName', value)}
                />
            </div>
            <div className={styles.row}>
                <TextField
                    label={t('account.profile.fields.avatarUrl')}
                    url
                    value={draft.avatarUrl ?? ''}
                    onChange={(value) => set('avatarUrl', value)}
                />
                <TextField
                    label={t('account.profile.fields.bannerUrl')}
                    url
                    value={draft.banner ?? ''}
                    onChange={(value) => set('banner', value)}
                />
            </div>
            <StatusField value={draft.status} onChange={(value) => set('status', value)} />
            <AboutField value={draft.about} onChange={(value) => set('about', value)} />
            <FavoriteAlbumsField albums={draft.favoriteAlbums} onChange={(albums) => set('favoriteAlbums', albums)} />
            <div className={styles.row}>
                <TextField
                    label={t('account.profile.fields.website')}
                    url
                    value={draft.website}
                    onChange={(value) => set('website', value)}
                />
                <TextField
                    label={t('account.profile.fields.lastfmUsername')}
                    value={draft.lastfmUsername ?? ''}
                    onChange={(value) => set('lastfmUsername', value)}
                />
            </div>
            <div className={styles.row}>
                <TextField
                    label={t('account.profile.fields.sonosphereUsername')}
                    value={draft.sonosphereUsername ?? ''}
                    onChange={(value) => set('sonosphereUsername', value)}
                />
                <div />
            </div>
            <PrivacyToggle
                label={t('account.profile.fields.showPlaylists')}
                shown={draft.privacy.playlists === 'public'}
                onChange={(shown) => setPrivacy('playlists', shown)}
            />
            <PrivacyToggle
                label={t('account.profile.fields.showLastfm')}
                shown={draft.privacy.lastfm === 'public'}
                onChange={(shown) => setPrivacy('lastfm', shown)}
            />
        </div>
    );
}

const normalizeDraft = (draft: Profile): Profile => ({
    ...draft,
    username: draft.username.trim(),
    displayName: draft.displayName.trim(),
    avatarUrl: draft.avatarUrl?.trim() || null,
    banner: draft.banner?.trim() || null,
    website: draft.website.trim(),
    lastfmUsername: draft.lastfmUsername?.trim() || null,
    sonosphereUsername: draft.sonosphereUsername?.trim() || null,
});

function EditProfileForm({ initial, onSaved }: { initial: Profile; onSaved: ((profile: Profile) => void) | null }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const userId = useAuth((state) => state.user?.id);
    const [draft, setDraft] = useState(initial);
    const [saving, setSaving] = useState(false);
    const check = useUsernameCheck(draft.username, initial.username);
    const set: SetField = (key, value) => setDraft((current) => ({ ...current, [key]: value }));

    const submit = async () => {
        if (BLOCKING.has(check)) return;
        setSaving(true);
        try {
            const saved = await updateProfile(normalizeDraft(draft));
            if (userId) invalidateQuery(`profile:${userId}`);
            invalidateQuery(`user:${saved.username.toLowerCase()}`);
            onSaved?.(saved);
            toast.success(i18n.t('account.profile.saved'));
            closeEditProfile();
            navigate(`/user/@${saved.username}`, { replace: initial.username === saved.username });
        } catch (error) {
            toast.error(i18n.t('account.profile.saveFailed'), { description: errorMessage(error) });
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            onClose={closeEditProfile}
            title={initial.username ? t('account.profile.edit') : t('account.profile.create')}
            size="lg"
            footer={
                <>
                    <Button variant="ghost" onClick={closeEditProfile}>
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        variant="primary"
                        loading={saving}
                        disabled={BLOCKING.has(check)}
                        onClick={() => void submit()}
                    >
                        {t('common.actions.save')}
                    </Button>
                </>
            }
        >
            <ProfileFields draft={draft} check={check} set={set} />
        </Modal>
    );
}

export function EditProfileModal() {
    const { profile, onSaved } = useEditProfile();
    return profile ? <EditProfileForm initial={profile} onSaved={onSaved} /> : null;
}
