import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { saveBlob } from '@/engine/downloads/media';
import { missingTrackLabel, missingTracksCsv, missingTracksFilename, missingTracksText } from '@/engine/import';
import { CSV_BOM } from '@/lib/csv';
import { copyText } from '@/lib/url';
import { Button, Modal, toast } from '@/ui';
import { closeMissingTracks, useMissingImport } from './missingStore';
import styles from './PlaylistImport.module.css';

export function MissingTracksModal() {
    const current = useMissingImport((state) => state.current);
    const [copied, setCopied] = useState(false);
    const { t } = useTranslation();
    if (!current) return null;
    const { playlistName, tracks } = current;

    const copy = async () => {
        if (!(await copyText(missingTracksText(playlistName, tracks)))) {
            toast.error(t('shared.import.missing.copyFailed'));
            return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const exportCsv = () =>
        saveBlob(
            new Blob([CSV_BOM, missingTracksCsv(tracks)], { type: 'text/csv;charset=utf-8;' }),
            missingTracksFilename(playlistName)
        );

    return (
        <Modal
            open
            onClose={closeMissingTracks}
            title={t('shared.import.missing.title')}
            description={t('shared.import.missing.description')}
            footer={
                <>
                    <Button variant="ghost" onClick={() => void copy()}>
                        {copied ? t('shared.import.missing.copied') : t('shared.import.missing.copy')}
                    </Button>
                    <Button variant="ghost" onClick={exportCsv}>
                        {t('shared.import.missing.exportCsv')}
                    </Button>
                    <Button variant="primary" onClick={closeMissingTracks}>
                        {t('shared.import.missing.ok')}
                    </Button>
                </>
            }
        >
            <ul
                className={styles.missingList}
                aria-label={t('shared.import.missing.listLabel', { count: tracks.length })}
            >
                {tracks.map((track, index) => (
                    <li key={index}>{missingTrackLabel(track)}</li>
                ))}
            </ul>
        </Modal>
    );
}
