import { siDiscord, siGithub } from 'simple-icons';
import { CalendarHeart, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n';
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
    if (await copyText(url)) toast.success(i18n.t('account.donate.linkCopied'));
    else toast.error(i18n.t('account.donate.copyFailed'));
};

export function OtherWays({ managing, onManage }: { managing: boolean; onManage: () => void }) {
    const { t } = useTranslation();
    return (
        <section className={styles.card} aria-labelledby="donate-other-ways">
            <h2 className={styles.cardTitle} id="donate-other-ways">
                {t('account.donate.otherWays.title')}
            </h2>
            <div className={styles.ways}>
                {!managing && (
                    <button type="button" className={styles.way} onClick={onManage}>
                        <CalendarHeart aria-hidden="true" />
                        {t('account.donate.manage.link')}
                    </button>
                )}
                <a
                    className={styles.way}
                    href="https://github.com/monochrome-music/monochrome"
                    target="_blank"
                    rel="noreferrer"
                >
                    <BrandIcon icon={siGithub} size={16} />
                    {t('account.donate.otherWays.star')}
                </a>
                <a className={styles.way} href="https://discord.gg/bSC5EJYVgp" target="_blank" rel="noreferrer">
                    <BrandIcon icon={siDiscord} size={16} />
                    {t('account.donate.otherWays.discord')}
                </a>
                <button type="button" className={styles.way} onClick={() => void share()}>
                    <Share2 aria-hidden="true" />
                    {t('account.donate.otherWays.share')}
                </button>
            </div>
        </section>
    );
}
