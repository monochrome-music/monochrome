import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { openAuthWindow } from '@/engine/desktop';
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

const statusText = (t: TFunction, status: ServiceStatus, name: string): string => {
    if (status.connected) {
        return status.username
            ? t('settings.scrobbling.connect.connectedAs', { username: status.username })
            : t('settings.scrobbling.connect.connected');
    }
    if (status.phase === 'opening') return t('settings.scrobbling.connect.opening');
    if (status.phase !== 'idle') return t('settings.scrobbling.connect.waiting');
    return t('settings.scrobbling.connect.description', { service: name });
};

function ServiceAction({ id, status }: { id: AudioscrobblerId; status: ServiceStatus }) {
    const { t } = useTranslation();
    const connect = useScrobble((state) => state.connect);
    const cancel = useScrobble((state) => state.cancelConnect);
    const disconnect = useScrobble((state) => state.disconnect);
    if (status.connected) {
        return (
            <Button variant="secondary" size="sm" onClick={() => disconnect(id)}>
                {t('settings.scrobbling.connect.disconnect')}
            </Button>
        );
    }
    if (status.phase !== 'idle') {
        return (
            <Button variant="ghost" size="sm" onClick={() => cancel(id)}>
                {t('common.actions.cancel')}
            </Button>
        );
    }
    return (
        <Button size="sm" onClick={() => void connect(id, openAuthWindow())}>
            {t('settings.scrobbling.connect.connect')}
        </Button>
    );
}

function ConnectService({ id, name, enabled, loveOnLike }: ConnectServiceProps) {
    const { t } = useTranslation();
    const status = useScrobble((state) => state.services[id]);

    return (
        <>
            <SettingRow
                label={name}
                description={
                    <>
                        <span className={styles.status} data-connected={status.connected || undefined}>
                            {statusText(t, status, name)}
                        </span>
                        {status.error && <span className={styles.error}> {status.error}</span>}
                    </>
                }
            >
                <ServiceAction id={id} status={status} />
            </SettingRow>
            {status.connected && (
                <>
                    <ToggleSetting
                        name={enabled}
                        label={t('settings.scrobbling.connect.enable.label')}
                        description={t('settings.scrobbling.connect.enable.description', { service: name })}
                    />
                    <ToggleSetting
                        name={loveOnLike}
                        label={t('settings.scrobbling.connect.loveOnLike.label')}
                        description={t('settings.scrobbling.connect.loveOnLike.description', { service: name })}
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
