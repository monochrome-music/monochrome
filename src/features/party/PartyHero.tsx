import { Link2, LogOut } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import type { PartyState } from '@/engine/party/types';
import { copyLink } from '@/features/shared';
import { useParty } from '@/stores/party';
import { confirm } from '@/ui';
import { NowPlayingCard } from './NowPlayingCard';
import styles from './PartyHero.module.css';
import { useCovers } from '@/stores/customCovers';

export function PartyHero({ state }: { state: PartyState }) {
    const covers = useCovers();
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const { party, members, role } = state;
    const isHost = role === 'host';
    const hostName = party.hostName || members.find((member) => member.isHost)?.name || t('party.hero.unknownHost');
    const cover = party.currentTrack ? covers.track(party.currentTrack, 640) : null;
    const coverStyle = cover
        ? ({ '--party-cover': `url("${cover.replace(/["\\\n]/g, '')}")` } as CSSProperties)
        : undefined;

    const leave = async () => {
        if (isHost) {
            const end = await confirm({
                title: t('party.hero.endConfirm.title'),
                description: t('party.hero.endConfirm.description'),
                confirmLabel: t('party.hero.endConfirm.confirm'),
                danger: true,
            });
            if (!end) return;
        }
        await useParty.getState().leave(isHost);
        navigate('/parties');
    };

    return (
        <section className={styles.hero} data-cover={cover ? '' : undefined} style={coverStyle}>
            <div className={styles.backdrop} aria-hidden="true" />
            <div className={styles.top}>
                <span className={styles.live}>
                    <span className={styles.dot} />
                    {t('party.hero.badge')}
                </span>
                <div className={styles.actions}>
                    <button
                        type="button"
                        className={styles.action}
                        onClick={() => void copyLink(`/party/${party.id}`)}
                        aria-label={t('party.hero.copyInvite')}
                    >
                        <Link2 />
                        <span>{t('party.hero.copyInvite')}</span>
                    </button>
                    <button
                        type="button"
                        className={styles.action}
                        data-danger=""
                        onClick={() => void leave()}
                        aria-label={t('party.hero.leave')}
                    >
                        <LogOut />
                        <span>{t('party.hero.leave')}</span>
                    </button>
                </div>
            </div>
            <div className={styles.head}>
                <h1 className={styles.title}>{party.name}</h1>
                <p className={styles.meta}>{t('party.hero.meta', { host: hostName, count: members.length })}</p>
            </div>
            <NowPlayingCard track={party.currentTrack} isPlaying={party.isPlaying} isHost={isHost} cover={cover} />
        </section>
    );
}
