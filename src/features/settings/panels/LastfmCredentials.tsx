import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSetting } from '@/stores/settings';
import { useScrobble } from '@/stores/scrobble';
import { Button, Input, toast } from '@/ui';
import { SwitchRow } from '../rows/SwitchRow';
import styles from './Panels.module.css';

function CredentialsForm() {
    const { t } = useTranslation();
    const savedKey = useSetting('lastfmCustomApiKey');
    const savedSecret = useSetting('lastfmCustomApiSecret');
    const save = useScrobble((state) => state.setLastfmCustomCredentials);
    const [apiKey, setApiKey] = useState(savedKey);
    const [apiSecret, setApiSecret] = useState(savedSecret);

    return (
        <div className={styles.stack}>
            <div className={styles.hint}>{t('settings.scrobbling.lastfmCredentials.hint')}</div>
            <div className={styles.row}>
                <Input
                    aria-label={t('settings.scrobbling.lastfmCredentials.apiKeyLabel')}
                    placeholder={t('settings.scrobbling.lastfmCredentials.apiKey')}
                    wrapperClassName={styles.grow}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                />
                <Input
                    aria-label={t('settings.scrobbling.lastfmCredentials.apiSecretLabel')}
                    placeholder={t('settings.scrobbling.lastfmCredentials.apiSecret')}
                    type="password"
                    wrapperClassName={styles.grow}
                    value={apiSecret}
                    onChange={(event) => setApiSecret(event.target.value)}
                />
            </div>
            <div className={styles.row}>
                <Button
                    size="sm"
                    disabled={!apiKey.trim() || !apiSecret.trim()}
                    onClick={() => {
                        save({ apiKey, apiSecret });
                        toast.success(t('settings.scrobbling.lastfmCredentials.saved'));
                    }}
                >
                    {t('common.actions.save')}
                </Button>
                <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                        save(null);
                        setApiKey('');
                        setApiSecret('');
                    }}
                >
                    {t('settings.scrobbling.lastfmCredentials.clear')}
                </Button>
            </div>
        </div>
    );
}

export function LastfmCredentials() {
    const { t } = useTranslation();
    const enabled = useSetting('lastfmCustomCredentials');
    const setEnabled = useScrobble((state) => state.setLastfmUseCustomCredentials);
    return (
        <>
            <SwitchRow
                label={t('settings.scrobbling.lastfmCredentials.label')}
                description={t('settings.scrobbling.lastfmCredentials.description')}
                checked={enabled}
                onCheckedChange={setEnabled}
            />
            {enabled && <CredentialsForm />}
        </>
    );
}
