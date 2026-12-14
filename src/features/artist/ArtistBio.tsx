import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal } from '@/ui';
import styles from './Artist.module.css';
import { bioPreview, cleanBio, PREVIEW_LENGTH } from './bio';

export function ArtistBio({ name, biography }: { name: string; biography: string }) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const text = cleanBio(biography);
    if (!text) return null;
    const paragraphs = text.split(/\n+/).filter(Boolean);

    return (
        <>
            <p className={styles.bio}>
                {bioPreview(text.replace(/\s+/g, ' '))}
                {text.length > PREVIEW_LENGTH && (
                    <button type="button" className={styles.readMore} onClick={() => setOpen(true)}>
                        {t('catalog.artist.readMore')}
                    </button>
                )}
            </p>
            <Modal
                open={open}
                onClose={() => setOpen(false)}
                title={t('catalog.artist.biography')}
                description={name}
                size="lg"
            >
                <div className={styles.bioFull}>
                    {paragraphs.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                    ))}
                </div>
            </Modal>
        </>
    );
}
