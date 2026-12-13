import { useState } from 'react';
import { saveBlob } from '@/engine/downloads/media';
import { missingTrackLabel, missingTracksCsv, missingTracksFilename, missingTracksText } from '@/engine/import';
import { copyText } from '@/lib/url';
import { Button, Modal, toast } from '@/ui';
import { closeMissingTracks, useMissingImport } from './missingStore';
import styles from './PlaylistImport.module.css';

export function MissingTracksModal() {
    const current = useMissingImport((state) => state.current);
    const [copied, setCopied] = useState(false);
    if (!current) return null;
    const { playlistName, tracks } = current;

    const copy = async () => {
        if (!(await copyText(missingTracksText(playlistName, tracks)))) {
            toast.error('Could not copy to clipboard');
            return;
        }
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const exportCsv = () =>
        saveBlob(
            new Blob([missingTracksCsv(tracks)], { type: 'text/csv;charset=utf-8;' }),
            missingTracksFilename(playlistName)
        );

    return (
        <Modal
            open
            onClose={closeMissingTracks}
            title="Some tracks were not added"
            description="This could be an issue with the import, so try searching for them and adding them yourself. Monochrome might also not have them."
            footer={
                <>
                    <Button variant="ghost" onClick={() => void copy()}>
                        {copied ? 'Copied!' : 'Copy to clipboard'}
                    </Button>
                    <Button variant="ghost" onClick={exportCsv}>
                        Export as CSV
                    </Button>
                    <Button variant="primary" onClick={closeMissingTracks}>
                        OK
                    </Button>
                </>
            }
        >
            <ul className={styles.missingList} aria-label={`${tracks.length} missing tracks`}>
                {tracks.map((track, index) => (
                    <li key={index}>{missingTrackLabel(track)}</li>
                ))}
            </ul>
        </Modal>
    );
}
