import { Heart } from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import { ButtonLink, TextLink } from '@/ui';
import styles from './About.module.css';
import { Contributors } from './Contributors';

const REPO = 'https://github.com/monochrome-music/monochrome';
const REPO_NAME = 'monochrome-music/monochrome';
const SEPARATOR = '·';
const COMMIT: string = import.meta.env.VITE_COMMIT_HASH ?? 'dev';

function AboutFooter() {
    const { t } = useTranslation();
    return (
        <footer className={styles.footer}>
            <p className={styles.version}>{t('shell.about.version', { version: '2.5.0' })}</p>
            <p className={styles.version}>
                {t('shell.about.commit')}{' '}
                {COMMIT === 'dev' || COMMIT === 'unknown' ? (
                    COMMIT
                ) : (
                    <TextLink href={`${REPO}/commit/${COMMIT}`} external tone="default">
                        {COMMIT}
                    </TextLink>
                )}{' '}
                {SEPARATOR}{' '}
                <TextLink href={REPO} external tone="default">
                    {REPO_NAME}
                </TextLink>
            </p>
            <p className={styles.disclaimer}>{t('shell.about.disclaimer')}</p>
            <p className={styles.disclaimer}>
                <Trans i18nKey="shell.about.legal" />
            </p>
        </footer>
    );
}

export default function AboutPage() {
    const { t } = useTranslation();
    return (
        <div className={styles.page}>
            <h1 className={styles.heading}>{t('shell.about.title')}</h1>
            <p className={styles.description}>{t('shell.about.description')}</p>
            <section className={styles.donate}>
                <h2 className={styles.heading}>{t('shell.about.support.title')}</h2>
                <p className={styles.muted}>
                    <Trans i18nKey="shell.about.support.description" />
                </p>
                <div className={styles.donateActions}>
                    <ButtonLink href="/donate">{t('shell.about.support.donate')}</ButtonLink>
                    <ButtonLink href={REPO} external>
                        {t('shell.about.support.star')}
                    </ButtonLink>
                </div>
            </section>
            <p className={styles.credit}>
                <Trans
                    i18nKey="shell.about.credit"
                    values={{ name: 'Edideaur' }}
                    components={{
                        heart: <Heart className={styles.heart} aria-label={t('shell.about.love')} />,
                        link: (
                            <TextLink href="https://instagram.com/edideaur/" external tone="default">
                                {null}
                            </TextLink>
                        ),
                    }}
                />
            </p>
            <p className={styles.credit}>{t('shell.about.commissions')}</p>
            <h3 className={styles.contributorsTitle}>{t('shell.about.contributors.title')}</h3>
            <Contributors />
            <AboutFooter />
        </div>
    );
}
