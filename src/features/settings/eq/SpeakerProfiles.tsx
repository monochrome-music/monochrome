import { useEffect, useState } from 'react';
import {
    SPEAKER_ACTIVE_PROFILE,
    createSpeakerProfile,
    loadSpeakerProfiles,
    saveSpeakerProfiles,
    type SpeakerProfile,
    type SpeakerProfiles as Profiles,
} from '@/engine/audio/speaker-profiles';
import { toast } from '@/ui';
import { useDef } from '../useDef';
import styles from './Eq.module.css';
import { ProfileItem, ProfileSaveBar } from './ProfileList';
import { useSpeakerEq } from './speakerStore';

export function SpeakerProfiles() {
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
        await saveSpeakerProfiles(next).catch(() => toast.error('Could not save speaker profiles'));
    };

    const save = async () => {
        const { config, channels } = useSpeakerEq.getState();
        const id = `spk_${Date.now()}`;
        const profile = createSpeakerProfile(name.trim() || `Speaker ${config}`, config, channels);
        await persist({ ...profiles, [id]: profile });
        setActive(id);
        setName('');
        toast.success('Profile saved');
    };

    const load = (id: string, profile: SpeakerProfile) => {
        useSpeakerEq.getState().loadProfile(profile);
        setActive(id);
        toast.success(`Loaded "${profile.name}"`);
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
                label="Speaker profile name"
                placeholder="Profile name"
                value={name}
                onChange={setName}
                onSave={() => void save()}
            />
            {list.length > 0 && (
                <ul className={styles.results} aria-label="Saved speaker profiles">
                    {list.map(([id, profile]) => (
                        <ProfileItem
                            key={id}
                            title={profile.name || 'Unnamed'}
                            name={profile.name}
                            meta={`${profile.config} · ${profile.channels?.length ?? 0} ch`}
                            current={id === active}
                            loadVerb="Load"
                            onLoad={() => load(id, profile)}
                            onDelete={() => void remove(id)}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
