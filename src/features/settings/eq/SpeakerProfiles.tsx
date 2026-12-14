import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
    SPEAKER_ACTIVE_PROFILE,
    createSpeakerProfile,
    loadSpeakerProfiles,
    saveSpeakerProfiles,
    type SpeakerProfile,
    type SpeakerProfiles as Profiles,
} from '@/engine/audio/speaker-profiles';
import { i18n } from '@/i18n';
import { toast } from '@/ui';
import { useDef } from '../useDef';
import styles from './Eq.module.css';
import { ProfileItem, ProfileSaveBar } from './ProfileList';
import { useSpeakerEq } from './speakerStore';

export function SpeakerProfiles() {
    const { t } = useTranslation();
    const [profiles, setProfiles] = useState<Profiles>({});
    const [active, setActive] = useDef(SPEAKER_ACTIVE_PROFILE);
    const [name, setName] = useState('');

    useEffect(() => {
        let alive = true;
        void loadSpeakerProfiles().then((loaded) => {
            if (alive) setProfiles(loaded);
        });
        return () => {
            alive = false;
        };
    }, []);

    const persist = async (next: Profiles) => {
        setProfiles(next);
        await saveSpeakerProfiles(next).catch(() => toast.error(i18n.t('settings.eq.speaker.profilesSaveFailed')));
    };

    const save = async () => {
        const { config, channels } = useSpeakerEq.getState();
        const id = `spk_${Date.now()}`;
        const profile = createSpeakerProfile(
            name.trim() || i18n.t('settings.eq.speaker.defaultProfileName', { config }),
            config,
            channels
        );
        await persist({ ...profiles, [id]: profile });
        setActive(id);
        setName('');
        toast.success(i18n.t('settings.eq.profiles.saved'));
    };

    const load = (id: string, profile: SpeakerProfile) => {
        useSpeakerEq.getState().loadProfile(profile);
        setActive(id);
        toast.success(i18n.t('settings.eq.profiles.loaded', { name: profile.name }));
    };

    const remove = async (id: string) => {
        const next = { ...profiles };
        delete next[id];
        await persist(next);
        if (active === id) setActive('');
    };

    const list = Object.entries(profiles);

    return (
        <div className={styles.search}>
            <ProfileSaveBar
                label={t('settings.eq.speaker.profileName')}
                placeholder={t('settings.eq.profiles.name')}
                value={name}
                onChange={setName}
                onSave={() => void save()}
            />
            {list.length > 0 && (
                <ul className={styles.results} aria-label={t('settings.eq.speaker.profiles')}>
                    {list.map(([id, profile]) => (
                        <ProfileItem
                            key={id}
                            title={profile.name || t('settings.eq.profiles.unnamed')}
                            name={profile.name}
                            meta={t('settings.eq.speaker.profileMeta', {
                                config: profile.config,
                                count: profile.channels?.length ?? 0,
                            })}
                            current={id === active}
                            loadLabel={t('settings.eq.profiles.load', { name: profile.name })}
                            onLoad={() => load(id, profile)}
                            onDelete={() => void remove(id)}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
