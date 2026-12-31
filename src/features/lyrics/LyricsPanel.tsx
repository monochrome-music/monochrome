import {
    AArrowDown,
    AArrowUp,
    ArrowDownUp,
    Maximize,
    Check,
    Download,
    Languages,
    Minus,
    Plus,
    RotateCcw,
    Speech,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLayout } from '@/app/layoutStore';
import { fullscreenSupported, toggleFullscreen, useFullscreen } from '@/features/player/fullscreen';
import { useNowPlaying } from '@/features/player/nowPlayingStore';
import { saveBlob } from '@/engine/downloads';
import {
    adjustLyricsScale,
    buildLrc,
    buildTtml,
    containsAsianText,
    formatLyricsOffset,
    LYRICS_SCALE,
    LYRICS_SETTINGS,
    OFFSET_STEP_MS,
    type LyricsData,
} from '@/engine/lyrics';
import { setSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { useDef } from '@/features/settings/useDef';
import { formatNumber } from '@/i18n/format';
import { usePlayer } from '@/stores/player';
import { EmptyState, IconButton, MenuItem, MenuLabel, MenuSeparator, MoreMenu, PanelHeader } from '@/ui';
import type { AmLyricsElement } from './amLyrics';
import { adjustLyricsOffset, useLyricsOffset } from './clock';
import styles from './LyricsPanel.module.css';
import { LyricsView } from './LyricsView';
import { useLyricsData, useRomajiMode } from './useLyrics';
import { useLyricsSource } from './useLyricsSource';

const MIME = { lrc: 'text/plain;charset=utf-8', txt: 'text/plain;charset=utf-8', ttml: 'application/xml' };

const saveLyrics = (track: Track, text: string, extension: keyof typeof MIME) =>
    saveBlob(new Blob([text], { type: MIME[extension] }), `${track.artist.name} - ${track.title}.${extension}`);

function LyricsMenu({ track, lyrics }: { track: Track; lyrics: LyricsData | null | undefined }) {
    const { t } = useTranslation();
    const offset = useLyricsOffset();
    const step = formatNumber(OFFSET_STEP_MS / 1000, { style: 'unit', unit: 'second', unitDisplay: 'narrow' });
    const romaji = useRomajiMode();
    const [scale] = useDef(LYRICS_SETTINGS.scale);
    const lrc = lyrics ? buildLrc(lyrics, track) : null;
    const ttml = buildTtml(lyrics, track);
    return (
        <MoreMenu label={t('player.lyrics.options')} placement="bottom-end" variant="ghost" size="sm">
            <MenuLabel>{t('player.lyrics.textSize', { size: formatNumber(scale, { style: 'percent' }) })}</MenuLabel>
            <MenuItem
                icon={<AArrowDown />}
                keepOpen
                disabled={scale <= LYRICS_SCALE.min}
                onSelect={() => adjustLyricsScale(-LYRICS_SCALE.step)}
            >
                {t('player.lyrics.smaller')}
            </MenuItem>
            <MenuItem
                icon={<AArrowUp />}
                keepOpen
                disabled={scale >= LYRICS_SCALE.max}
                onSelect={() => adjustLyricsScale(LYRICS_SCALE.step)}
            >
                {t('player.lyrics.larger')}
            </MenuItem>
            <MenuItem icon={<RotateCcw />} keepOpen disabled={scale === 1} onSelect={() => adjustLyricsScale(null)}>
                {t('player.lyrics.resetSize')}
            </MenuItem>
            <MenuSeparator />
            <MenuLabel>{t('player.lyrics.syncOffset', { offset: formatLyricsOffset(offset) })}</MenuLabel>
            <MenuItem icon={<Minus />} keepOpen onSelect={() => adjustLyricsOffset(-OFFSET_STEP_MS)}>
                {t('player.lyrics.earlier', { step })}
            </MenuItem>
            <MenuItem icon={<Plus />} keepOpen onSelect={() => adjustLyricsOffset(OFFSET_STEP_MS)}>
                {t('player.lyrics.later', { step })}
            </MenuItem>
            <MenuItem icon={<RotateCcw />} keepOpen disabled={offset === 0} onSelect={() => adjustLyricsOffset(null)}>
                {t('player.lyrics.resetOffset')}
            </MenuItem>
            {containsAsianText(`${track.title} ${track.artist.name}`) && (
                <>
                    <MenuSeparator />
                    <MenuItem
                        icon={romaji ? <Check /> : undefined}
                        onSelect={() => setSetting(LYRICS_SETTINGS.romajiMode, !romaji)}
                    >
                        {t('player.lyrics.romajiMode')}
                    </MenuItem>
                </>
            )}
            <MenuSeparator />
            <MenuItem icon={<Download />} disabled={!lrc} onSelect={() => lrc && saveLyrics(track, lrc, 'lrc')}>
                {t('player.lyrics.downloadLrc')}
            </MenuItem>
            <MenuItem icon={<Download />} disabled={!ttml} onSelect={() => ttml && saveLyrics(track, ttml, 'ttml')}>
                {t('player.lyrics.downloadTtml')}
            </MenuItem>
            <MenuItem
                icon={<Download />}
                disabled={!lyrics?.plain}
                onSelect={() => lyrics?.plain && saveLyrics(track, lyrics.plain, 'txt')}
            >
                {t('player.lyrics.downloadText')}
            </MenuItem>
        </MoreMenu>
    );
}

function LyricsPanelBody({ track }: { track: Track }) {
    const { t } = useTranslation();
    const lyrics = useLyricsData(track);
    const [element, setElement] = useState<AmLyricsElement | null>(null);
    const source = useLyricsSource(element);
    const [romanize, setRomanize] = useDef(LYRICS_SETTINGS.romanize);
    const [translate, setTranslate] = useDef(LYRICS_SETTINGS.translate);
    return (
        <>
            <PanelHeader
                title={t('common.nouns.lyrics')}
                onClose={() => useLayout.getState().closeSidePanel()}
                actions={
                    <>
                        {source && (
                            <IconButton
                                label={t('player.lyrics.switchSource', { source: source.name })}
                                icon={<ArrowDownUp />}
                                size="sm"
                                disabled={source.busy}
                                onClick={() => void element?.switchSource()}
                            />
                        )}
                        <IconButton
                            label={t('player.lyrics.romanization')}
                            icon={<Speech />}
                            size="sm"
                            active={romanize}
                            aria-pressed={romanize}
                            onClick={() => setRomanize(!romanize)}
                        />
                        <IconButton
                            label={t('player.lyrics.translate')}
                            icon={<Languages />}
                            size="sm"
                            active={translate}
                            aria-pressed={translate}
                            onClick={() => setTranslate(!translate)}
                        />
                        {fullscreenSupported() && (
                            <IconButton
                                label={t('player.nowPlaying.fullscreen')}
                                icon={<Maximize />}
                                size="sm"
                                onClick={() => {
                                    useNowPlaying.setState({ showLyrics: true });
                                    useNowPlaying.getState().setOpen(true);
                                    if (!useFullscreen.getState().on) toggleFullscreen();
                                }}
                            />
                        )}
                        <LyricsMenu track={track} lyrics={lyrics} />
                    </>
                }
            />
            <div className={styles.body}>
                <LyricsView track={track} onElement={setElement} />
            </div>
        </>
    );
}

export function LyricsPanel() {
    const { t } = useTranslation();
    const track = usePlayer((state) => state.track);
    if (!track) {
        return (
            <>
                <PanelHeader title={t('common.nouns.lyrics')} onClose={() => useLayout.getState().closeSidePanel()} />
                <EmptyState
                    compact
                    title={t('player.lyrics.nothingPlaying')}
                    description={t('player.lyrics.nothingPlayingHint')}
                />
            </>
        );
    }
    return <LyricsPanelBody track={track} />;
}
