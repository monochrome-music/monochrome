import type { AudioscrobblerId } from '@/engine/scrobble/audioscrobbler';
import { useScrobble, type ServiceStatus } from '@/stores/scrobble';
import { Button } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { ToggleSetting } from '../rows/ToggleSetting';
import type { BoolSetting } from '../types';
import styles from './Panels.module.css';

interface ConnectServiceProps {
    id: AudioscrobblerId;
    name: string;
    enabled: BoolSetting;
    loveOnLike: BoolSetting;
}

const statusText = (status: ServiceStatus, name: string): string => {
    if (status.connected) return `Connected${status.username ? ` as ${status.username}` : ''}`;
    if (status.phase === 'opening') return 'Opening authorization…';
    if (status.phase !== 'idle') return 'Waiting for authorization…';
    return `Scrobble what you listen to on ${name}`;
};

function ServiceAction({ id, status }: { id: AudioscrobblerId; status: ServiceStatus }) {
    const connect = useScrobble((state) => state.connect);
    const cancel = useScrobble((state) => state.cancelConnect);
    const disconnect = useScrobble((state) => state.disconnect);
    if (status.connected) {
        return (
            <Button variant="secondary" size="sm" onClick={() => disconnect(id)}>
                Disconnect
            </Button>
        );
    }
    if (status.phase !== 'idle') {
        return (
            <Button variant="ghost" size="sm" onClick={() => cancel(id)}>
                Cancel
            </Button>
        );
    }
    return (
        <Button size="sm" onClick={() => void connect(id, window.open('', '_blank'))}>
            Connect
        </Button>
    );
}

function ConnectService({ id, name, enabled, loveOnLike }: ConnectServiceProps) {
    const status = useScrobble((state) => state.services[id]);

    return (
        <>
            <SettingRow
                label={name}
                description={
                    <>
                        <span className={styles.status} data-connected={status.connected || undefined}>
                            {statusText(status, name)}
                        </span>
                        {status.error && <span className={styles.error}> {status.error}</span>}
                    </>
                }
            >
                <ServiceAction id={id} status={status} />
            </SettingRow>
            {status.connected && (
                <>
                    <ToggleSetting name={enabled} label="Enable Scrobbling" description={`Send plays to ${name}`} />
                    <ToggleSetting
                        name={loveOnLike}
                        label="Love on Like"
                        description={`Love tracks on ${name} when you like them here`}
                    />
                </>
            )}
        </>
    );
}

export const SonosphereConnect = () => (
    <ConnectService id="sonosphere" name="Sonosphere" enabled="sonosphere" loveOnLike="sonosphereLoveOnLike" />
);
export const LastfmConnect = () => (
    <ConnectService id="lastfm" name="Last.fm" enabled="lastfm" loveOnLike="lastfmLoveOnLike" />
);
export const LibrefmConnect = () => (
    <ConnectService id="librefm" name="Libre.fm" enabled="librefm" loveOnLike="librefmLoveOnLike" />
);
