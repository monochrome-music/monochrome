import { usePlayer } from '@/stores/player';
import { Button, Modal, TextLink } from '@/ui';
import { closeTrackInfo, trackInfo, useTrackInfo, type InfoRow } from './trackInfo';
import styles from './TrackInfo.module.css';

const Rows = ({ rows, className }: { rows: InfoRow[]; className?: string }) => (
    <dl className={className}>
        {rows.map(([label, value]) => (
            <div key={label} className={styles.row}>
                <dt>{label}</dt>
                <dd>{value}</dd>
            </div>
        ))}
    </dl>
);

export function TrackInfoModal() {
    const track = useTrackInfo((state) => state.track);
    const served = usePlayer((state) => (track && state.track?.id === track.id ? state.served : null));
    if (!track) return null;
    const info = trackInfo(track, served);
    const tracker = track.source.type === 'tracker';

    return (
        <Modal
            open
            onClose={closeTrackInfo}
            title={track.title}
            description={tracker ? 'Unreleased Track' : undefined}
            footer={
                <Button variant="primary" onClick={closeTrackInfo}>
                    Close
                </Button>
            }
        >
            <Rows rows={info.rows} className={styles.rows} />
            {info.notes && (
                <section className={styles.block}>
                    <h4 className={styles.blockTitle}>Notes</h4>
                    <p className={styles.notes}>{info.notes}</p>
                </section>
            )}
            {info.sourceUrl && (
                <section className={styles.block}>
                    <h4 className={styles.blockTitle}>Source URL</h4>
                    <TextLink href={info.sourceUrl} external className={styles.url}>
                        {info.sourceUrl}
                    </TextLink>
                </section>
            )}
            <Rows rows={info.ids} className={styles.ids} />
        </Modal>
    );
}
