import { ChevronDown, FileUp, Import } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { IMPORT_ACCEPT } from '@/engine/import';
import type { MessageKey } from '@/i18n/keys';
import { Button, Input, Switch, Tabs, TextLink } from '@/ui';
import styles from './PlaylistImport.module.css';
import type { FileKind, ImportKind } from './runImport';
import type { CsvSource, ImportChoice } from './usePlaylistImport';

const FILE_KINDS: { value: FileKind; label: string }[] = [
    { value: 'csv', label: 'CSV' },
    { value: 'jspf', label: 'JSPF' },
    { value: 'xspf', label: 'XSPF' },
    { value: 'xml', label: 'XML' },
    { value: 'm3u', label: 'M3U' },
];

const HINTS: Record<Exclude<FileKind, 'csv'>, MessageKey> = {
    jspf: 'shared.import.hints.jspf',
    xspf: 'shared.import.hints.xspf',
    xml: 'shared.import.hints.xml',
    m3u: 'shared.import.hints.m3u',
};

const CSV_SOURCES: { value: CsvSource; label: string }[] = [
    { value: 'spotify', label: 'Spotify' },
    { value: 'apple', label: 'Apple Music' },
];

const GUIDES: Record<CsvSource, ReactNode> = {
    spotify: (
        <Trans
            i18nKey="shared.import.guideSpotify"
            components={{ link: <TextLink external href="https://exportify.app/" children={null} /> }}
        />
    ),
    apple: (
        <Trans
            i18nKey="shared.import.guideApple"
            components={{
                link: (
                    <TextLink
                        external
                        href="https://www.tunemymusic.com/transfer/spotify-to-apple-music"
                        children={null}
                    />
                ),
            }}
        />
    ),
};

interface ImportSectionProps {
    choice: ImportChoice;
    onChange: (choice: ImportChoice) => void;
    disabled: boolean;
    canLike: boolean;
}

interface FilePickerProps {
    kind: FileKind;
    file: File | null;
    onPick: (file: File | null) => void;
    disabled: boolean;
}

function FilePicker({ kind, file, onPick, disabled }: FilePickerProps) {
    const input = useRef<HTMLInputElement>(null);
    const { t } = useTranslation();
    return (
        <div className={styles.picker}>
            <input
                ref={input}
                type="file"
                hidden
                accept={IMPORT_ACCEPT[kind]}
                onChange={(event) => {
                    const picked = event.target.files?.[0];
                    event.target.value = '';
                    if (picked) onPick(picked);
                }}
            />
            <Button size="sm" icon={<FileUp />} disabled={disabled} onClick={() => input.current?.click()}>
                {t('shared.import.chooseFile')}
            </Button>
            <span className={styles.fileName}>{file?.name ?? t('shared.import.noFile')}</span>
        </div>
    );
}

interface CsvOptionsProps {
    choice: ImportChoice;
    update: (patch: Partial<ImportChoice>) => void;
    picker: ReactNode;
}

function CsvOptions({ choice, update, picker }: CsvOptionsProps) {
    const { t } = useTranslation();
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
            <p className={styles.hint}>{GUIDES[choice.csvSource]}</p>
            {picker}
            <p className={styles.hint}>{t('shared.import.csvEnglish')}</p>
            <label className={styles.toggle}>
                <span className={styles.toggleText}>
                    <span>{t('shared.import.strictAlbum')}</span>
                    <span className={styles.hint}>{t('shared.import.strictAlbumHint')}</span>
                </span>
                <Switch
                    checked={choice.strictAlbumMatch}
                    onCheckedChange={(strictAlbumMatch) => update({ strictAlbumMatch })}
                />
            </label>
        </>
    );
}

function LinkField({
    url,
    onChange,
    disabled,
    follows,
}: {
    url: string;
    onChange: (url: string) => void;
    disabled: boolean;
    follows: boolean;
}) {
    const { t } = useTranslation();
    return (
        <>
            <Input
                type="url"
                inputMode="url"
                aria-label={t('shared.import.link.label')}
                placeholder={t('shared.import.link.label')}
                value={url}
                disabled={disabled}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => onChange(event.target.value)}
            />
            <p className={styles.hint}>{t('shared.import.link.hint')}</p>
            {follows && <p className={styles.hint}>{t('shared.import.link.follow')}</p>}
        </>
    );
}

export function ImportSection({ choice, onChange, disabled, canLike }: ImportSectionProps) {
    const { t } = useTranslation();
    const update = (patch: Partial<ImportChoice>) => onChange({ ...choice, ...patch });
    const { kind } = choice;
    const kinds: { value: ImportKind; label: string }[] = [
        { value: 'link', label: t('shared.import.link.tab') },
        ...FILE_KINDS,
    ];
    const picker = kind !== 'link' && (
        <FilePicker kind={kind} file={choice.file} disabled={disabled} onPick={(file) => update({ file })} />
    );

    return (
        <details className={styles.section}>
            <summary className={styles.summary}>
                <Import />
                <span>{t('shared.import.title')}</span>
                <ChevronDown className={styles.chevron} />
            </summary>
            <div className={styles.body}>
                <Tabs
                    items={kinds}
                    value={kind}
                    onChange={(next) => update({ kind: next, file: null })}
                    label={t('shared.import.format')}
                    variant="pill"
                />
                {kind === 'link' && (
                    <LinkField
                        follows={!choice.toLiked}
                        url={choice.url}
                        disabled={disabled}
                        onChange={(url) => update({ url })}
                    />
                )}
                {kind === 'csv' && <CsvOptions choice={choice} update={update} picker={picker} />}
                {kind !== 'link' && kind !== 'csv' && (
                    <>
                        {picker}
                        <p className={styles.hint}>{t(HINTS[kind])}</p>
                    </>
                )}
                {canLike && (
                    <label className={styles.toggle}>
                        <span className={styles.toggleText}>
                            <span>{t('shared.import.toLiked')}</span>
                            <span className={styles.hint}>{t('shared.import.toLikedHint')}</span>
                        </span>
                        <Switch
                            checked={choice.toLiked}
                            disabled={disabled}
                            onCheckedChange={(toLiked) => update({ toLiked })}
                        />
                    </label>
                )}
                <p className={styles.warn}>{t('shared.import.warning')}</p>
            </div>
        </details>
    );
}
