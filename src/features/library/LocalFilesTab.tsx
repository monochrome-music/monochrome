import { FolderOpen } from 'lucide-react';
import { useEffect } from 'react';
import { chooseLocalFolder, initLocalFiles, loadSavedFolder } from '@/engine/local/library';
import { localFilesSupport } from '@/engine/local/support';
import { CollectionActions, NoMatches, usePlayCollection } from '@/features/shared';
import { errorMessage } from '@/lib/error';
import { getTrackArtists } from '@/lib/track';
import { useLocalFiles } from '@/stores/localFiles';
import { Button, EmptyState, Spinner, TextLink, toast } from '@/ui';
import styles from './Library.module.css';
import { LocalTrackList } from './LocalTrackList';
import { matchQuery } from './matchQuery';

const SOURCE = { key: 'local-files' };

const report = (work: Promise<void>) =>
    void work.catch((error: unknown) => toast.error('Failed to access folder', { description: errorMessage(error) }));

const choose = () => report(chooseLocalFolder());

function UnsupportedReason({ reason }: { reason: 'brave' | 'engine' | 'generic' }) {
    const helium = (
        <>
            We recommend{' '}
            <TextLink href="https://helium.computer/" external>
                Helium
            </TextLink>
            .
        </>
    );
    if (reason === 'brave') {
        return "We've detected you're on Brave, which disables the File System Access API by default. Paste brave://flags/#file-system-access-api into your address bar, change it to Enabled, and relaunch your browser.";
    }
    if (reason === 'engine') {
        return (
            <>
                Local Files is only available on Chromium-based browsers because Firefox and Safari do not support the
                File System Access API. {helium}
            </>
        );
    }
    return (
        <>Your browser doesn&apos;t support the File System Access API, which is required for Local Files. {helium}</>
    );
}

function Unsupported({ reason }: { reason: 'brave' | 'engine' | 'generic' }) {
    return (
        <EmptyState
            icon={<FolderOpen />}
            title="Local Files unavailable"
            description={<UnsupportedReason reason={reason} />}
        />
    );
}

function LocalFiles({ query }: { query: string }) {
    const { status, folder, tracks: all } = useLocalFiles();
    const tracks = all.filter((track) => matchQuery(query, track.title, getTrackArtists(track), track.album?.title));
    const playback = usePlayCollection(SOURCE, () => tracks);

    useEffect(() => {
        report(initLocalFiles());
    }, []);

    if (status === 'idle') return null;
    if (status === 'empty' || status === 'locked' || (status === 'ready' && !all.length))
        return (
            <EmptyState
                icon={<FolderOpen />}
                title={status === 'ready' ? `No audio files in "${folder}"` : 'Play files from your device'}
                description="Select a folder on your device to play local files. Metadata reading is basic (FLAC/MP3 tags)."
                action={
                    status === 'locked' ? (
                        <Button variant="primary" onClick={() => report(loadSavedFolder())}>
                            Load &quot;{folder}&quot;
                        </Button>
                    ) : (
                        <Button variant="primary" onClick={choose}>
                            {status === 'ready' ? 'Change Folder' : 'Select Music Folder'}
                        </Button>
                    )
                }
            />
        );

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions playback={playback} playLabel="Play">
                    <Button onClick={choose} disabled={status === 'scanning'}>
                        Change Folder
                    </Button>
                </CollectionActions>
                <span className={styles.localCount}>
                    {status === 'scanning' && <Spinner size="sm" />}
                    {folder} · {all.length} {all.length === 1 ? 'file' : 'files'}
                </span>
            </div>
            {tracks.length ? <LocalTrackList tracks={tracks} source={SOURCE} /> : status === 'ready' && <NoMatches />}
        </>
    );
}

export function LocalFilesTab({ query }: { query: string }) {
    const support = localFilesSupport();
    return support.supported ? <LocalFiles query={query} /> : <Unsupported reason={support.reason} />;
}
