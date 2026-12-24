import { Link2, ListMusic, Users, Wifi, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listShared, removeMember, setInvite, type SharedDoc } from '@/engine/shared/api';
import { watchShared } from '@/engine/shared/live';
import { saveShared, sharePlaylist } from '@/engine/storage/playlists';
import type { PlaylistMember, SharedInfo, UserPlaylist } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { shareUrl } from '@/lib/url';
import { useAuth } from '@/stores/auth';
import { useLibrary } from '@/stores/library';
import { Avatar, Button, ButtonLink, confirm, IconButton, Input, Modal, toast } from '@/ui';
import { copyLink } from './actions';
import styles from './CollaborateModal.module.css';
import { deleteUserPlaylist } from './deletePlaylist';
import { DisplayNameField } from './DisplayNameField';
import { closeCollaborate, useModals } from './modals';
import { invitePath } from './paths';
import { useQuery } from './useQuery';

const nameOf = (member: PlaylistMember) => member.name ?? i18n.t('shared.collaborate.unnamed');

function StartSharing({ playlist }: { playlist: UserPlaylist }) {
    const { t } = useTranslation();
    const user = useAuth((state) => state.user);
    const [busy, setBusy] = useState(false);
    const [typed, setTyped] = useState<string | null>(null);
    const status = useQuery(user ? `shared-name:${user.id}` : null, listShared);
    const nameless = status.data?.yourName === null;
    const name = typed ?? user?.name ?? '';

    const start = async () => {
        if (!user) return;
        setBusy(true);
        try {
            const { shared } = await sharePlaylist(playlist.id, user.id, nameless ? name.trim() : undefined);
            watchShared();
            if (shared?.invite) await copyLink(invitePath(shared.invite));
        } catch (error) {
            toast.error(i18n.t('shared.collaborate.startFailed'), { description: errorMessage(error) });
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={styles.body}>
            <ul className={styles.points}>
                <li>
                    <ListMusic aria-hidden="true" />
                    {t('shared.collaborate.points.edit')}
                </li>
                <li>
                    <Users aria-hidden="true" />
                    {t('shared.collaborate.points.seen')}
                </li>
                <li>
                    <Wifi aria-hidden="true" />
                    {t('shared.collaborate.points.online')}
                </li>
            </ul>
            {nameless && <DisplayNameField value={name} onChange={setTyped} />}
            {user ? (
                <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={busy || status.loading}
                    disabled={nameless && !name.trim()}
                    onClick={() => void start()}
                >
                    {t('shared.collaborate.start')}
                </Button>
            ) : (
                <div className={styles.section}>
                    <p className={styles.hint}>{t('shared.collaborate.signIn')}</p>
                    <ButtonLink href="/account" variant="primary" size="lg" fullWidth onClick={closeCollaborate}>
                        {t('common.actions.signIn')}
                    </ButtonLink>
                </div>
            )}
        </div>
    );
}

type Change = (request: () => Promise<SharedDoc>) => Promise<boolean>;

function InviteLink({
    id,
    invite,
    busy,
    change,
}: {
    id: string;
    invite: string | null;
    busy: boolean;
    change: Change;
}) {
    const { t } = useTranslation();
    if (!invite)
        return (
            <div className={styles.section}>
                <p className={styles.hint}>{t('shared.collaborate.linkOff')}</p>
                <Button icon={<Link2 />} disabled={busy} onClick={() => void change(() => setInvite(id, true))}>
                    {t('shared.collaborate.turnOn')}
                </Button>
            </div>
        );
    const reset = async () => {
        if (await change(() => setInvite(id, true))) toast.success(i18n.t('shared.collaborate.linkReset'));
    };
    return (
        <div className={styles.section}>
            <div className={styles.link}>
                <Input
                    readOnly
                    value={shareUrl(invitePath(invite))}
                    aria-label={t('shared.collaborate.link')}
                    onFocus={(event) => event.target.select()}
                />
                <Button variant="primary" onClick={() => void copyLink(invitePath(invite))}>
                    {t('common.actions.copy')}
                </Button>
            </div>
            <p className={styles.hint}>{t('shared.collaborate.linkHint')}</p>
            <div className={styles.linkActions}>
                <Button size="sm" disabled={busy} onClick={() => void reset()}>
                    {t('shared.collaborate.resetLink')}
                </Button>
                <Button size="sm" disabled={busy} onClick={() => void change(() => setInvite(id, false))}>
                    {t('shared.collaborate.turnOff')}
                </Button>
            </div>
        </div>
    );
}

function MemberRow({ member, onRemove }: { member: PlaylistMember; onRemove?: () => void }) {
    const { t } = useTranslation();
    const name = nameOf(member);
    return (
        <li className={styles.member}>
            <Avatar src={member.avatar} name={name} />
            <span className={styles.name}>{name}</span>
            {member.you && <span className={styles.tag}>{t('shared.collaborate.you')}</span>}
            {member.owner && <span className={styles.tag}>{t('shared.collaborate.owner')}</span>}
            {onRemove && (
                <IconButton
                    label={t('shared.collaborate.remove', { name })}
                    icon={<X />}
                    variant="ghost"
                    size="sm"
                    onClick={onRemove}
                />
            )}
        </li>
    );
}

function People({ playlist, shared }: { playlist: UserPlaylist; shared: SharedInfo }) {
    const { t } = useTranslation();
    const [busy, setBusy] = useState(false);

    const change: Change = async (request) => {
        setBusy(true);
        try {
            await saveShared(await request(), shared.account);
            return true;
        } catch (error) {
            toast.error(i18n.t('shared.collaborate.updateFailed'), { description: errorMessage(error) });
            return false;
        } finally {
            setBusy(false);
        }
    };

    const remove = async (member: PlaylistMember) => {
        const confirmed = await confirm({
            title: i18n.t('shared.collaborate.removeConfirm.title', { name: nameOf(member) }),
            description: i18n.t('shared.collaborate.removeConfirm.description'),
            confirmLabel: i18n.t('common.actions.remove'),
            danger: true,
        });
        if (confirmed) await change(() => removeMember(playlist.id, member.id));
    };

    const leave = async () => {
        if (await deleteUserPlaylist(playlist)) closeCollaborate();
    };

    return (
        <div className={styles.body}>
            {shared.owner && <InviteLink id={playlist.id} invite={shared.invite} busy={busy} change={change} />}
            <div className={styles.section}>
                <h3 className={styles.heading}>{t('shared.collaborate.members', { count: shared.members.length })}</h3>
                <ul className={styles.members}>
                    {shared.members.map((member) => (
                        <MemberRow
                            key={member.id}
                            member={member}
                            onRemove={shared.owner && !member.owner && !busy ? () => void remove(member) : undefined}
                        />
                    ))}
                </ul>
            </div>
            {!shared.owner && (
                <Button variant="danger" onClick={() => void leave()}>
                    {t('shared.collaborate.leave')}
                </Button>
            )}
        </div>
    );
}

export function CollaborateModal() {
    const { t } = useTranslation();
    const id = useModals((state) => state.collaborate);
    const playlist = useLibrary((state) => state.playlists.find((item) => item.id === id));
    if (!playlist) return null;
    return (
        <Modal
            open
            onClose={closeCollaborate}
            size="sm"
            title={t('shared.collaborate.title', { name: playlist.name })}
            description={playlist.shared ? undefined : t('shared.collaborate.intro')}
        >
            {playlist.shared ? (
                <People playlist={playlist} shared={playlist.shared} />
            ) : (
                <StartSharing playlist={playlist} />
            )}
        </Modal>
    );
}
