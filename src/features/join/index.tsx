import { Link2Off } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useParams } from 'wouter';
import { acceptInvite, isGone, previewInvite, type InvitePreview } from '@/engine/shared/api';
import { watchShared } from '@/engine/shared/live';
import { saveShared } from '@/engine/storage/playlists';
import { DisplayNameField, LoadError, useQuery, userPlaylistPath } from '@/features/shared';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useAuth } from '@/stores/auth';
import { useCovers } from '@/stores/customCovers';
import { Button, ButtonLink, Cover, EmptyState, Spinner, toast } from '@/ui';
import styles from './Join.module.css';
import { rememberInvite } from './pending';

function Invite({ code, preview }: { code: string; preview: InvitePreview }) {
    const { t } = useTranslation();
    const covers = useCovers();
    const [, navigate] = useLocation();
    const user = useAuth((state) => state.user);
    const [busy, setBusy] = useState(false);
    const [typed, setTyped] = useState<string | null>(null);
    const nameless = user !== null && preview.yourName === null;
    const name = typed ?? user?.name ?? '';

    const join = async () => {
        if (!user) return;
        setBusy(true);
        try {
            const playlist = await saveShared(await acceptInvite(code, nameless ? name.trim() : undefined), user.id);
            watchShared();
            navigate(userPlaylistPath(playlist.id), { replace: true });
        } catch (error) {
            setBusy(false);
            toast.error(i18n.t('shared.collaborate.join.failed'), { description: errorMessage(error) });
        }
    };

    return (
        <div className={styles.page}>
            <Cover size="hero" eager src={covers.cover(preview.cover, 640)} />
            <div className={styles.text}>
                <p className={styles.lede}>
                    {preview.ownerName
                        ? t('shared.collaborate.join.invitedBy', { name: preview.ownerName })
                        : t('shared.collaborate.join.invited')}
                </p>
                <h1 className={styles.title}>{preview.name}</h1>
                <p className={styles.meta}>{t('common.entities.track', { count: preview.numberOfTracks })}</p>
                {preview.description && <p>{preview.description}</p>}
            </div>
            <p className={styles.hint}>{t('shared.collaborate.join.hint')}</p>
            {nameless && (
                <div className={styles.field}>
                    <DisplayNameField value={name} onChange={setTyped} />
                </div>
            )}
            {user ? (
                <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={busy}
                    disabled={nameless && !name.trim()}
                    onClick={() => void join()}
                >
                    {t('shared.collaborate.join.action')}
                </Button>
            ) : (
                <ButtonLink href="/account" variant="primary" size="lg" fullWidth onClick={() => rememberInvite(code)}>
                    {t('shared.collaborate.join.signIn')}
                </ButtonLink>
            )}
        </div>
    );
}

export default function JoinPage() {
    const { t } = useTranslation();
    const { code = '' } = useParams<{ code: string }>();
    const [, navigate] = useLocation();
    const [attempt, setAttempt] = useState(0);
    const user = useAuth((state) => state.user?.id ?? '');
    const settled = useAuth((state) => state.status === 'signed-in' || state.status === 'signed-out');
    const preview = useQuery(settled ? `invite:${code}:${user}:${attempt}` : null, () => previewInvite(code));
    const joined = preview.data?.id;

    useEffect(() => {
        if (joined) navigate(userPlaylistPath(joined), { replace: true });
    }, [joined, navigate]);

    if (preview.error)
        return isGone(preview.error) ? (
            <EmptyState
                icon={<Link2Off />}
                title={t('shared.collaborate.join.invalidTitle')}
                description={t('shared.collaborate.join.invalidDescription')}
            />
        ) : (
            <LoadError
                error={preview.error}
                what={t('common.nouns.playlist')}
                onRetry={() => setAttempt((count) => count + 1)}
            />
        );
    if (!preview.data || joined)
        return (
            <div className={styles.center}>
                <Spinner />
            </div>
        );
    return <Invite code={code} preview={preview.data} />;
}
