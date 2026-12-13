import { X } from 'lucide-react';
import type { Album } from '@/engine/types';
import { coverSrc } from '@/features/shared';
import { Cover, Field, IconButton, Textarea } from '@/ui';
import { CatalogPicker } from './CatalogPicker';
import styles from './EditProfile.module.css';

const MAX_ALBUMS = 5;

interface FavoriteAlbumsFieldProps {
    albums: readonly Album[];
    onChange: (albums: Album[]) => void;
}

export function FavoriteAlbumsField({ albums, onChange }: FavoriteAlbumsFieldProps) {
    const update = (index: number, patch: Partial<Album>) =>
        onChange(albums.map((album, i) => (i === index ? { ...album, ...patch } : album)));
    const add = (album: Album) => {
        if (albums.some((entry) => entry.id === album.id)) return;
        onChange([...albums, { ...album, description: '' }]);
    };

    return (
        <Field label="Favorite albums of all time" hint={`Up to ${MAX_ALBUMS} albums`}>
            <div className={styles.albums}>
                {albums.map((album, index) => (
                    <div key={album.id} className={styles.album}>
                        <Cover src={coverSrc(album.cover, 160)} size="sm" />
                        <div className={styles.albumBody}>
                            <div className={styles.albumHead}>
                                <span className={styles.resultText}>
                                    <span className={styles.resultTitle}>{album.title}</span>
                                    <span className={styles.resultSub}>{album.artist.name}</span>
                                </span>
                                <IconButton
                                    label={`Remove ${album.title}`}
                                    icon={<X />}
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => onChange(albums.filter((_, i) => i !== index))}
                                />
                            </div>
                            <Textarea
                                value={album.description ?? ''}
                                onChange={(event) => update(index, { description: event.target.value })}
                                placeholder="Why is this a favorite?"
                                aria-label={`Why ${album.title} is a favorite`}
                                rows={2}
                            />
                        </div>
                    </div>
                ))}
                <CatalogPicker
                    includeTracks={false}
                    placeholder={albums.length >= MAX_ALBUMS ? 'Maximum reached' : 'Search albums to add'}
                    disabled={albums.length >= MAX_ALBUMS}
                    onPick={(item) => {
                        if (item.kind === 'album') add(item);
                    }}
                />
            </div>
        </Field>
    );
}
