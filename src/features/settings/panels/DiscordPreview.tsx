import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { imageUrl } from '@/engine/api/images';
import { DISCORD_SETTINGS, presenceCard } from '@/engine/desktop/presence';
import { getPlayer } from '@/engine/playback/player';
import { getSetting, resetSetting, subscribeSetting, type SettingDef } from '@/engine/storage/settings';
import type { StreamProbe, Track } from '@/engine/types';
import { formatTime } from '@/lib/format';
import { usePlayer } from '@/stores/player';
import { Button } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './DiscordPreview.module.css';

const APP = 'Monochrome';
const LOGO = '/assets/512.png';
const DEFS = DISCORD_SETTINGS as readonly SettingDef<unknown>[];
const SAMPLE_PROBE = { codec: 'flac', lossless: true, bitDepth: 24, sampleRateHz: 96000 } as StreamProbe;
const SAMPLE_POSITION = { position: 72, duration: 214 };

const settingsKey = () => JSON.stringify(DEFS.map(getSetting));
const isDefault = () => DEFS.every((def) => getSetting(def) === def.fallback);

const useDiscordSettings = (): string =>
    useSyncExternalStore(
        useCallback((onChange: () => void) => {
            const offs = DEFS.map((def) => subscribeSetting(def, onChange));
            return () => offs.forEach((off) => off());
        }, []),
        settingsKey
    );

const readPlayback = () => {
    const { active, stream } = getPlayer().core;
    const duration = Number.isFinite(active.duration) && active.duration > 0 ? active.duration : 0;
    return { position: active.currentTime || 0, duration, probe: stream?.probe ?? null };
};

const usePlayback = (live: boolean) => {
    const [state, setState] = useState(readPlayback);
    useEffect(() => {
        if (!live) return;
        const id = setInterval(() => setState(readPlayback()), 1000);
        return () => clearInterval(id);
    }, [live]);
    return state;
};

export function DiscordPreview() {
    const { t } = useTranslation();
    const playing = usePlayer((state) => state.track);
    const playback = usePlayback(playing !== null);
    useDiscordSettings();

    const sample = useMemo(
        () =>
            ({
                id: 'sample',
                title: t('settings.discord.preview.song'),
                artist: { id: 'sample', name: t('settings.discord.preview.artist') },
                artists: [{ id: 'sample', name: t('settings.discord.preview.artist') }],
                album: { id: 'sample', title: t('settings.discord.preview.album') },
                source: { type: 'catalog' },
            }) as unknown as Track,
        [t]
    );
    const card = presenceCard(playing ?? sample, playing ? playback.probe : SAMPLE_PROBE);
    const { position, duration } = playing
        ? { position: playback.position, duration: playback.duration || playing.duration || 0 }
        : SAMPLE_POSITION;
    const saved = playing?.album?.cover ? imageUrl(playing.album.cover, 160) : '';
    const cover = saved.startsWith('https://') ? saved : LOGO;
    const name = card.name ?? APP;
    const status = [name, card.state, card.details][card.status] ?? name;

    return (
        <>
            <SettingRow
                label={t('settings.discord.preview.label')}
                description={
                    playing
                        ? t('settings.discord.preview.description')
                        : t('settings.discord.preview.descriptionSample')
                }
            >
                <Button
                    size="sm"
                    icon={<RotateCcw />}
                    disabled={isDefault()}
                    onClick={() => DEFS.forEach((def) => resetSetting(def))}
                >
                    {t('settings.discord.preview.reset')}
                </Button>
            </SettingRow>
            <div className={styles.preview}>
                <span className={styles.status}>{t('settings.discord.preview.listening', { name: status })}</span>
                <div className={styles.card}>
                    <span className={styles.heading}>{t('settings.discord.preview.listening', { name })}</span>
                    <div className={styles.body}>
                        <div className={styles.art}>
                            <img className={styles.cover} src={cover} alt="" />
                            {card.badge && <img className={styles.badge} src={LOGO} alt="" />}
                        </div>
                        <div className={styles.lines}>
                            {card.details && (
                                <span className={styles.title} data-link={card.details_url ? '' : undefined}>
                                    {card.details}
                                </span>
                            )}
                            {card.state && (
                                <span className={styles.line} data-link={card.state_url ? '' : undefined}>
                                    {card.state}
                                </span>
                            )}
                            {card.large_text && <span className={styles.line}>{card.large_text}</span>}
                            {card.progress && duration > 0 && (
                                <div className={styles.progress}>
                                    <span>{formatTime(position)}</span>
                                    <div className={styles.bar}>
                                        <div
                                            className={styles.fill}
                                            style={{ width: `${Math.min(1, position / duration) * 100}%` }}
                                        />
                                    </div>
                                    <span>{formatTime(duration)}</span>
                                </div>
                            )}
                        </div>
                    </div>
                    {card.buttons.map((button) => (
                        <span key={button?.label} className={styles.button}>
                            {button?.label}
                        </span>
                    ))}
                </div>
            </div>
        </>
    );
}
