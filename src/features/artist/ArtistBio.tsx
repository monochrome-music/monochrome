import { useState } from 'react';
import { Modal } from '@/ui';
import styles from './Artist.module.css';
import { bioPreview, cleanBio, PREVIEW_LENGTH } from './bio';

export function ArtistBio({ name, biography }: { name: string; biography: string }) {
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
                        Read More
                    </button>
                )}
            </p>
            <Modal open={open} onClose={() => setOpen(false)} title="Artist Biography" description={name} size="lg">
                <div className={styles.bioFull}>
                    {paragraphs.map((paragraph, index) => (
                        <p key={index}>{paragraph}</p>
                    ))}
                </div>
            </Modal>
        </>
    );
}
