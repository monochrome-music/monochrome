import { useTranslation } from 'react-i18next';
import { formatNumber } from '@/i18n/format';
import { useQuery } from '@/features/shared';
import { Spinner } from '@/ui';
import styles from './About.module.css';
import { loadContributors } from './contributorsApi';

export function Contributors() {
    const { t } = useTranslation();
    const { data, error } = useQuery('about:contributors', loadContributors);
    if (error && !data) return <h4 className={styles.failed}>{t('shell.about.contributors.failed')}</h4>;
    if (!data) return <Spinner className={styles.loading} label={t('shell.about.contributors.loading')} />;
    return (
        <ul className={styles.contributors}>
            {data.map((user) => (
                <li key={user.login} className={styles.contributor}>
                    <a
                        href={`https://github.com/${encodeURIComponent(user.login)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        <img
                            src={`${user.avatar_url}&s=50`}
                            alt={user.login}
                            width={50}
                            height={50}
                            loading="lazy"
                            crossOrigin="anonymous"
                            referrerPolicy="no-referrer"
                        />
                        <span className={styles.login}>{user.login}</span>
                        <span className={styles.count}>
                            {t('shell.about.contributors.count', {
                                count: user.contributions,
                                value: formatNumber(user.contributions),
                            })}
                        </span>
                    </a>
                </li>
            ))}
        </ul>
    );
}
