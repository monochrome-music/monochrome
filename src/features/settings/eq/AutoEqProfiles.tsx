import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { TargetCurve } from '@/engine/audio/autoeq-data';
import type { HeadphoneEntry } from '@/engine/audio/autoeq-importer';
import type { EqBand, FrequencyPoint } from '@/engine/audio/biquad';
import { AUTOEQ, deleteAutoEqProfile, saveAutoEqProfile, type AutoEqProfile } from '@/engine/audio/eq-storage';
import { i18n } from '@/i18n';
import { toast } from '@/ui';
import { useDef } from '../useDef';
import { correctedCurve } from './autoeqCurves';
import styles from './Eq.module.css';
import { ProfileItem, ProfileSaveBar } from './ProfileList';
import { equalizer } from './useEq';

interface ProfileDraft {
    headphone: HeadphoneEntry;
    target: TargetCurve;
    bands: EqBand[];
    measurement: FrequencyPoint[];
    maxFreq: number;
    sampleRate: number;
}

const applyProfile = (profile: AutoEqProfile, setActive: (id: string) => void) => {
    equalizer.applyBands(profile.bands, { skipPreamp: true });
    equalizer.setPreamp(profile.preamp);
    setActive(profile.id);
    toast.success(i18n.t('settings.eq.profiles.applied', { name: profile.name }));
};

export function AutoEqProfiles({ draft }: { draft: ProfileDraft | null }) {
    const { t } = useTranslation();
    const [profiles] = useDef(AUTOEQ.profiles);
    const [active, setActive] = useDef(AUTOEQ.activeProfile);
    const [name, setName] = useState('');

    const save = () => {
        if (!draft) return;
        const snapshot = equalizer.snapshot;
        const id = saveAutoEqProfile({
            name: name.trim() || draft.headphone.name,
            headphoneName: draft.headphone.name,
            headphoneType: draft.headphone.type,
            targetId: draft.target.id,
            targetLabel: draft.target.label,
            bandCount: draft.bands.length,
            maxFreq: draft.maxFreq,
            sampleRate: draft.sampleRate,
            bands: draft.bands,
            gains: snapshot.gains,
            preamp: snapshot.preamp,
            measurementData: draft.measurement,
            targetData: draft.target.data,
            correctedData: correctedCurve(draft.measurement, draft.bands, draft.sampleRate),
            createdAt: Date.now(),
        });
        setActive(id);
        setName('');
        toast.success(t('settings.eq.profiles.saved'));
    };

    const list = Object.values(profiles).sort((a, b) => b.createdAt - a.createdAt);

    return (
        <div className={styles.search}>
            <ProfileSaveBar
                label={t('settings.eq.profiles.name')}
                placeholder={draft ? draft.headphone.name : t('settings.eq.autoeq.runToSave')}
                value={name}
                disabled={!draft}
                onChange={setName}
                onSave={save}
            />
            {list.length > 0 && (
                <ul className={styles.results} aria-label={t('settings.eq.profiles.list')}>
                    {list.map((profile) => (
                        <ProfileItem
                            key={profile.id}
                            title={profile.name}
                            name={profile.name}
                            meta={t('settings.eq.autoeq.profileMeta', {
                                target: profile.targetLabel,
                                count: profile.bandCount,
                            })}
                            current={profile.id === active}
                            loadLabel={t('settings.eq.profiles.apply', { name: profile.name })}
                            onLoad={() => applyProfile(profile, setActive)}
                            onDelete={() => deleteAutoEqProfile(profile.id)}
                        />
                    ))}
                </ul>
            )}
        </div>
    );
}
