import { useTranslation } from 'react-i18next';
import { sortMembers } from '@/engine/party/normalize';
import type { PartyMember } from '@/engine/party/types';
import { Avatar } from '@/ui';
import { Panel } from './Panel';
import styles from './Party.module.css';

interface MembersPanelProps {
    members: readonly PartyMember[];
    memberId: string | null;
}

function MemberTag({ member, memberId }: { member: PartyMember; memberId: string | null }) {
    const { t } = useTranslation();
    if (member.isHost) return <span className={styles.tag}>{t('party.members.host')}</span>;
    if (member.id !== memberId) return null;
    return (
        <span className={styles.tag} data-muted="">
            {t('party.members.you')}
        </span>
    );
}

export function MembersPanel({ members, memberId }: MembersPanelProps) {
    const { t } = useTranslation();
    return (
        <Panel title={t('party.members.title')} count={members.length}>
            <div className={styles.list}>
                {sortMembers(members).map((member) => (
                    <div key={member.id} className={styles.row}>
                        <Avatar src={member.avatarUrl} name={member.name || t('party.guest')} />
                        <span className={styles.name}>{member.name || t('party.guest')}</span>
                        <MemberTag member={member} memberId={memberId} />
                    </div>
                ))}
            </div>
        </Panel>
    );
}
