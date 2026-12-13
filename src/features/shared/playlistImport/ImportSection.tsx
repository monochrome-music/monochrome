import { ChevronDown, FileUp } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { IMPORT_ACCEPT } from '@/engine/import';
import { Button, Switch, Tabs, TextLink } from '@/ui';
import styles from './PlaylistImport.module.css';
import type { ImportKind } from './runImport';
import type { CsvSource, ImportChoice } from './usePlaylistImport';

const KINDS: { value: ImportKind; label: string }[] = [
    { value: 'csv', label: 'CSV' },
    { value: 'jspf', label: 'JSPF' },
    { value: 'xspf', label: 'XSPF' },
    { value: 'xml', label: 'XML' },
    { value: 'm3u', label: 'M3U' },
];

const HINTS: Record<Exclude<ImportKind, 'csv'>, string> = {
    jspf: 'JSON playlists, including MusicBrainz IDs.',
    xspf: 'From VLC, Audacious, Clementine and others.',
    xml: 'iTunes, Winamp and other XML playlists.',
    m3u: 'Extended M3U / M3U8 files.',
};

const CSV_SOURCES: { value: CsvSource; label: string }[] = [
    { value: 'spotify', label: 'Spotify' },
    { value: 'apple', label: 'Apple Music' },
];

const GUIDES: Record<CsvSource, ReactNode> = {
    spotify: (
        <>
            Export with{' '}
            <TextLink external href="https://exportify.app/">
                Exportify
            </TextLink>
            , then pick the .csv.
        </>
    ),
    apple: (
        <>
            Export with{' '}
            <TextLink external href="https://www.tunemymusic.com/transfer/spotify-to-apple-music">
                TuneMyMusic
            </TextLink>
            , then pick the .csv. Apple Music exports match less reliably.
        </>
    ),
};

interface ImportSectionProps {
    choice: ImportChoice;
    onChange: (choice: ImportChoice) => void;
    disabled: boolean;
}

interface FilePickerProps {
    kind: ImportKind;
    file: File | null;
    onPick: (file: File | null) => void;
    disabled: boolean;
}

function FilePicker({ kind, file, onPick, disabled }: FilePickerProps) {
    const input = useRef<HTMLInputElement>(null);
    return (
        <div className={styles.picker}>
            <input
                ref={input}
                type="file"
                hidden
                accept={IMPORT_ACCEPT[kind]}
                onChange={(event) => onPick(event.target.files?.[0] ?? null)}
            />
            <Button size="sm" icon={<FileUp />} disabled={disabled} onClick={() => input.current?.click()}>
                Choose file
            </Button>
            <span className={styles.fileName}>{file?.name ?? 'No file selected'}</span>
        </div>
    );
}

interface CsvOptionsProps {
    choice: ImportChoice;
    update: (patch: Partial<ImportChoice>) => void;
    picker: ReactNode;
}

function CsvOptions({ choice, update, picker }: CsvOptionsProps) {
    return (
        <>
            <div className={styles.sources}>
                {CSV_SOURCES.map((source) => (
                    <Button
                        key={source.value}
                        size="sm"
                        variant={choice.csvSource === source.value ? 'primary' : 'secondary'}
                        onClick={() => update({ csvSource: source.value })}
                    >
                        {source.label}
                    </Button>
                ))}
            </div>
            {choice.csvSource && (
                <>
                    <p className={styles.hint}>{GUIDES[choice.csvSource]}</p>
                    {picker}
                    <p className={styles.hint}>CSV headers must be in English.</p>
                </>
            )}
            <label className={styles.toggle}>
                <span className={styles.toggleText}>
                    <span>Strict album matching</span>
                    <span className={styles.hint}>Only match tracks from the same album.</span>
                </span>
                <Switch
                    checked={choice.strictAlbumMatch}
                    onCheckedChange={(strictAlbumMatch) => update({ strictAlbumMatch })}
                />
            </label>
        </>
    );
}

export function ImportSection({ choice, onChange, disabled }: ImportSectionProps) {
    const update = (patch: Partial<ImportChoice>) => onChange({ ...choice, ...patch });
    const picker = (
        <FilePicker kind={choice.kind} file={choice.file} disabled={disabled} onPick={(file) => update({ file })} />
    );

    return (
        <details className={styles.section}>
            <summary className={styles.summary}>
                <FileUp />
                <span>Import tracks from a file</span>
                <ChevronDown className={styles.chevron} />
            </summary>
            <div className={styles.body}>
                <Tabs
                    items={KINDS}
                    value={choice.kind}
                    onChange={(kind) => update({ kind, file: null })}
                    label="Import format"
                    variant="pill"
                />
                {choice.kind === 'csv' ? (
                    <CsvOptions choice={choice} update={update} picker={picker} />
                ) : (
                    <>
                        {picker}
                        <p className={styles.hint}>{HINTS[choice.kind]}</p>
                    </>
                )}
                <p className={styles.warn}>Matching isn&apos;t perfect, so check the playlist after importing.</p>
            </div>
        </details>
    );
}
