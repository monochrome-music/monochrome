import { FolderOpen } from 'lucide-react';
import { useEffect } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { chooseLocalFolder, initLocalFiles, loadSavedFolder } from '@/engine/local/library';
import { localFilesSupport } from '@/engine/local/support';
import { CollectionActions, NoMatches, usePlayCollection } from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { getTrackArtists } from '@/lib/track';
import { useLocalFiles } from '@/stores/localFiles';
import { Button, EmptyState, Spinner, TextLink, toast } from '@/ui';
import styles from './Library.module.css';
import { LocalTrackList } from './LocalTrackList';
import { matchQuery } from './matchQuery';

const SOURCE = { key: 'local-files' };

const report = (work: Promise<void>) =>
    void work.catch((error: unknown) => toast.error(i18n.t('library.local.accessFailed'), { description: errorMessage(error) }));

const choose = () => report(chooseLocalFolder());

function UnsupportedReason({ reason }: { reason: 'brave' | 'engine' | 'generic' }) {
    const { t } = useTranslation();
    if (reason === 'brave') return t('library.local.unsupported.brave', { flag: 'brave://flags/#file-system-access-api' });
    return (
        <Trans
            i18nKey={reason === 'engine' ? 'library.local.unsupported.engine' : 'library.local.unsupported.generic'}
            components={{ link: <TextLink href="https://helium.computer/" external children={null} /> }}
        />
    );
}

function Unsupported({ reason }: { reason: 'brave' | 'engine' | 'generic' }) {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<FolderOpen />}
            title={t('library.local.unsupported.title')}
            description={<UnsupportedReason reason={reason} />}
        />
    );
}

function LocalFiles({ query }: { query: string }) {
    const { t } = useTranslation();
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
                title={
                    status === 'ready'
                        ? t('library.local.noAudioFiles', { folder })
                        : t('library.local.playFromDevice')
                }
                description={t('library.local.selectDescription')}
                action={
                    status === 'locked' ? (
                        <Button variant="primary" onClick={() => report(loadSavedFolder())}>
                            {t('library.local.loadFolder', { folder })}
                        </Button>
                    ) : (
                        <Button variant="primary" onClick={choose}>
                            {status === 'ready' ? t('library.local.changeFolder') : t('library.local.selectFolder')}
                        </Button>
                    )
                }
            />
        );

    return (
        <>
            <div className={styles.listActions}>
                <CollectionActions playback={playback} playLabel={t('common.actions.play')}>
                    <Button onClick={choose} disabled={status === 'scanning'}>
                        {t('library.local.changeFolder')}
                    </Button>
                </CollectionActions>
                <span className={styles.localCount}>
                    {status === 'scanning' && <Spinner size="sm" />}
                    {t('library.local.summary', { folder, count: all.length })}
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
