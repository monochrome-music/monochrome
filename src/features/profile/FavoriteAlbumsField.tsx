import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Album } from '@/engine/types';
import { Cover, Field, IconButton, Textarea } from '@/ui';
import { CatalogPicker } from './CatalogPicker';
import styles from './EditProfile.module.css';
import { useCovers } from '@/stores/customCovers';

const MAX_ALBUMS = 5;

interface FavoriteAlbumsFieldProps {
    albums: readonly Album[];
    onChange: (albums: Album[]) => void;
}

export function FavoriteAlbumsField({ albums, onChange }: FavoriteAlbumsFieldProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    const update = (index: number, patch: Partial<Album>) =>
        onChange(albums.map((album, i) => (i === index ? { ...album, ...patch } : album)));
    const add = (album: Album) => {
        if (albums.some((entry) => entry.id === album.id)) return;
        onChange([...albums, { ...album, description: '' }]);
    };

    return (
        <Field
            label={t('account.profile.favorites.title')}
            hint={t('account.profile.favorites.limit', { count: MAX_ALBUMS })}
        >
            <div className={styles.albums}>
                {albums.map((album, index) => (
                    <div key={album.id} className={styles.album}>
                        <Cover src={covers.album(album, 160)} size="sm" />
                        <div className={styles.albumBody}>
                            <div className={styles.albumHead}>
                                <span className={styles.resultText}>
                                    <span className={styles.resultTitle}>{album.title}</span>
                                    <span className={styles.resultSub}>{album.artist.name}</span>
                                </span>
                                <IconButton
                                    label={t('account.profile.favorites.remove', { title: album.title })}
                                    icon={<X />}
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => onChange(albums.filter((_, i) => i !== index))}
                                />
                            </div>
                            <Textarea
                                value={album.description ?? ''}
                                onChange={(event) => update(index, { description: event.target.value })}
                                placeholder={t('account.profile.favorites.whyPlaceholder')}
                                aria-label={t('account.profile.favorites.whyLabel', { title: album.title })}
                                rows={2}
                            />
                        </div>
                    </div>
                ))}
                <CatalogPicker
                    includeTracks={false}
                    placeholder={
                        albums.length >= MAX_ALBUMS
                            ? t('account.profile.favorites.maxReached')
                            : t('account.profile.favorites.search')
                    }
                    disabled={albums.length >= MAX_ALBUMS}
                    onPick={(item) => {
                        if (item.kind === 'album') add(item);
                    }}
                />
            </div>
        </Field>
    );
}
