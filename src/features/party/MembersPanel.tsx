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
    if (member.isHost) return <span className={styles.tag}>Host</span>;
    if (member.id !== memberId) return null;
    return (
        <span className={styles.tag} data-muted="">
            You
        </span>
    );
}

export function MembersPanel({ members, memberId }: MembersPanelProps) {
    return (
        <Panel title="Listeners" count={members.length}>
            <div className={styles.list}>
                {sortMembers(members).map((member) => (
                    <div key={member.id} className={styles.row}>
                        <Avatar src={member.avatarUrl} name={member.name || 'Guest'} />
                        <span className={styles.name}>{member.name || 'Guest'}</span>
                        <MemberTag member={member} memberId={memberId} />
                    </div>
                ))}
            </div>
        </Panel>
    );
}
