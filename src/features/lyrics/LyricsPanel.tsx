import { Check, Download, Languages, Minus, Plus, RotateCcw, Speech } from 'lucide-react';
import { useLayout } from '@/app/layoutStore';
import { saveBlob } from '@/engine/downloads';
import {
    buildLrc,
    buildTtml,
    containsAsianText,
    formatLyricsOffset,
    LYRICS_SETTINGS,
    OFFSET_STEP_MS,
    type LyricsData,
} from '@/engine/lyrics';
import { setSetting } from '@/engine/storage/settings';
import type { Track } from '@/engine/types';
import { useDef } from '@/features/settings/useDef';
import { usePlayer } from '@/stores/player';
import { EmptyState, IconButton, MenuItem, MenuLabel, MenuSeparator, MoreMenu, PanelHeader } from '@/ui';
import { adjustLyricsOffset, useLyricsOffset } from './clock';
import styles from './LyricsPanel.module.css';
import { LyricsView } from './LyricsView';
import { useLyricsData, useRomajiMode } from './useLyrics';

const MIME = { lrc: 'text/plain;charset=utf-8', txt: 'text/plain;charset=utf-8', ttml: 'application/xml' };

const saveLyrics = (track: Track, text: string, extension: keyof typeof MIME) =>
    saveBlob(new Blob([text], { type: MIME[extension] }), `${track.artist.name} - ${track.title}.${extension}`);

function LyricsMenu({ track, lyrics }: { track: Track; lyrics: LyricsData | null | undefined }) {
    const offset = useLyricsOffset();
    const romaji = useRomajiMode();
    const lrc = lyrics ? buildLrc(lyrics, track) : null;
    const ttml = buildTtml(lyrics, track);
    return (
        <MoreMenu label="Lyrics options" placement="bottom-end" variant="ghost" size="sm">
            <MenuLabel>Sync offset: {formatLyricsOffset(offset)}</MenuLabel>
            <MenuItem icon={<Minus />} keepOpen onSelect={() => adjustLyricsOffset(-OFFSET_STEP_MS)}>
                Earlier by {OFFSET_STEP_MS / 1000}s
            </MenuItem>
            <MenuItem icon={<Plus />} keepOpen onSelect={() => adjustLyricsOffset(OFFSET_STEP_MS)}>
                Later by {OFFSET_STEP_MS / 1000}s
            </MenuItem>
            <MenuItem icon={<RotateCcw />} keepOpen disabled={offset === 0} onSelect={() => adjustLyricsOffset(null)}>
                Reset offset
            </MenuItem>
            {containsAsianText(`${track.title} ${track.artist.name}`) && (
                <>
                    <MenuSeparator />
                    <MenuItem
                        icon={romaji ? <Check /> : undefined}
                        onSelect={() => setSetting(LYRICS_SETTINGS.romajiMode, !romaji)}
                    >
                        Replace Japanese with romaji
                    </MenuItem>
                </>
            )}
            <MenuSeparator />
            <MenuItem icon={<Download />} disabled={!lrc} onSelect={() => lrc && saveLyrics(track, lrc, 'lrc')}>
                Download LRC
            </MenuItem>
            <MenuItem icon={<Download />} disabled={!ttml} onSelect={() => ttml && saveLyrics(track, ttml, 'ttml')}>
                Download TTML
            </MenuItem>
            <MenuItem
                icon={<Download />}
                disabled={!lyrics?.plain}
                onSelect={() => lyrics?.plain && saveLyrics(track, lyrics.plain, 'txt')}
            >
                Download text
            </MenuItem>
        </MoreMenu>
    );
}

function LyricsPanelBody({ track }: { track: Track }) {
    const lyrics = useLyricsData(track);
    const [romanize, setRomanize] = useDef(LYRICS_SETTINGS.romanize);
    const [translate, setTranslate] = useDef(LYRICS_SETTINGS.translate);
    return (
        <>
            <PanelHeader
                title="Lyrics"
                onClose={() => useLayout.getState().closeSidePanel()}
                actions={
                    <>
                        <IconButton
                            label="Romanization"
                            icon={<Speech />}
                            size="sm"
                            active={romanize}
                            aria-pressed={romanize}
                            onClick={() => setRomanize(!romanize)}
                        />
                        <IconButton
                            label="Translate to English"
                            icon={<Languages />}
                            size="sm"
                            active={translate}
                            aria-pressed={translate}
                            onClick={() => setTranslate(!translate)}
                        />
                        <LyricsMenu track={track} lyrics={lyrics} />
                    </>
                }
            />
            <div className={styles.body}>
                <LyricsView track={track} />
            </div>
        </>
    );
}

export function LyricsPanel() {
    const track = usePlayer((state) => state.track);
    if (!track) {
        return (
            <>
                <PanelHeader title="Lyrics" onClose={() => useLayout.getState().closeSidePanel()} />
                <EmptyState compact title="Nothing playing" description="Play a track to see its lyrics." />
            </>
        );
    }
    return <LyricsPanelBody track={track} />;
}
