import { siDiscord, siGithub } from 'simple-icons';
import { Share2 } from 'lucide-react';
import { copyText } from '@/lib/url';
import { BrandIcon, toast } from '@/ui';
import styles from './Donate.module.css';

const share = async () => {
    const url = window.location.origin;
    if (navigator.share) {
        try {
            await navigator.share({ title: 'Monochrome', url });
        } catch {
            return;
        }
        return;
    }
    if (await copyText(url)) toast.success('Link copied');
    else toast.error('Failed to copy');
};

export function OtherWays() {
    return (
        <section className={styles.card} aria-labelledby="donate-other-ways">
            <h2 className={styles.cardTitle} id="donate-other-ways">
                Other ways to help
            </h2>
            <div className={styles.ways}>
                <a
                    className={styles.way}
                    href="https://github.com/monochrome-music/monochrome"
                    target="_blank"
                    rel="noreferrer"
                >
                    <BrandIcon icon={siGithub} size={16} />
                    Star on GitHub
                </a>
                <a className={styles.way} href="https://discord.gg/bSC5EJYVgp" target="_blank" rel="noreferrer">
                    <BrandIcon icon={siDiscord} size={16} />
                    Join the Discord
                </a>
                <button type="button" className={styles.way} onClick={() => void share()}>
                    <Share2 aria-hidden="true" />
                    Share Monochrome
                </button>
            </div>
        </section>
    );
}
