import { Heart } from 'lucide-react';
import { ButtonLink, TextLink } from '@/ui';
import styles from './About.module.css';
import { Contributors } from './Contributors';

const REPO = 'https://github.com/monochrome-music/monochrome';
const COMMIT: string = import.meta.env.VITE_COMMIT_HASH ?? 'dev';

function AboutFooter() {
    return (
        <footer className={styles.footer}>
            <p className={styles.version}>Version 2.5.0</p>
            <p className={styles.version}>
                Commit{' '}
                {COMMIT === 'dev' || COMMIT === 'unknown' ? (
                    COMMIT
                ) : (
                    <TextLink href={`${REPO}/commit/${COMMIT}`} external tone="default">
                        {COMMIT}
                    </TextLink>
                )}{' '}
                ·{' '}
                <TextLink href={REPO} external tone="default">
                    monochrome-music/monochrome
                </TextLink>
            </p>
            <p className={styles.disclaimer}>
                This is an independent client and is not affiliated with or endorsed by any music streaming service.
            </p>
            <p className={styles.disclaimer}>
                This application does not host, store, or distribute any media files.
                <br />
                All content displayed or accessed through this app is provided by third‑party services and APIs that are
                publicly available on the internet.
                <br />
                We do not control, operate, or maintain any external content sources and are not responsible for the
                accuracy, availability, or legality of any content provided by third parties.
                <br />
                Users are solely responsible for how they use this application and for ensuring that their use complies
                with applicable laws and regulations in their jurisdiction.
            </p>
        </footer>
    );
}

export default function AboutPage() {
    return (
        <div className={styles.page}>
            <h1 className={styles.heading}>About Monochrome</h1>
            <p className={styles.description}>
                Monochrome is a lightweight, privacy-focused music streaming client designed for high-fidelity audio
                playback. Built with modern web technologies, it provides a clean, distraction-free listening
                experience.
            </p>
            <section className={styles.donate}>
                <h2 className={styles.heading}>Support Monochrome</h2>
                <p className={styles.muted}>
                    If Monochrome has been useful to you and you&apos;re able to, consider making a donation.
                    <br />
                    It helps pay for the server and domain, and you get to support us :)
                </p>
                <div className={styles.donateActions}>
                    <ButtonLink href="/donate">Donate to Monochrome</ButtonLink>
                    <ButtonLink href={REPO} external>
                        Star on GitHub
                    </ButtonLink>
                </div>
            </section>
            <p className={styles.credit}>
                made with <Heart className={styles.heart} aria-label="love" /> by{' '}
                <TextLink href="https://instagram.com/edideaur/" external tone="default">
                    Edideaur
                </TextLink>
                .
            </p>
            <p className={styles.credit}>
                We also take paid code commissions (we don&apos;t work for free)! Contact any of us for details.
            </p>
            <h3 className={styles.contributorsTitle}>Contributors List:</h3>
            <Contributors />
            <AboutFooter />
        </div>
    );
}
