import { useState } from 'react';
import { useSetting } from '@/stores/settings';
import { useScrobble } from '@/stores/scrobble';
import { Button, Input, toast } from '@/ui';
import { SwitchRow } from '../rows/SwitchRow';
import styles from './Panels.module.css';

function CredentialsForm() {
    const savedKey = useSetting('lastfmCustomApiKey');
    const savedSecret = useSetting('lastfmCustomApiSecret');
    const save = useScrobble((state) => state.setLastfmCustomCredentials);
    const [apiKey, setApiKey] = useState(savedKey);
    const [apiSecret, setApiSecret] = useState(savedSecret);

    return (
        <div className={styles.stack}>
            <div className={styles.hint}>Saving or clearing credentials signs you out of Last.fm.</div>
            <div className={styles.row}>
                <Input
                    aria-label="Last.fm API key"
                    placeholder="API key"
                    wrapperClassName={styles.grow}
                    value={apiKey}
                    onChange={(event) => setApiKey(event.target.value)}
                />
                <Input
                    aria-label="Last.fm API secret"
                    placeholder="API secret"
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
                        toast.success('Last.fm credentials saved');
                    }}
                >
                    Save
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
                    Clear
                </Button>
            </div>
        </div>
    );
}

export function LastfmCredentials() {
    const enabled = useSetting('lastfmCustomCredentials');
    const setEnabled = useScrobble((state) => state.setLastfmUseCustomCredentials);
    return (
        <>
            <SwitchRow
                label="Custom API Credentials"
                description="Use your own Last.fm API key and secret"
                checked={enabled}
                onCheckedChange={setEnabled}
            />
            {enabled && <CredentialsForm />}
        </>
    );
}
