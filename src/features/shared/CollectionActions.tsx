import { Download, ListPlus, Shuffle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, IconButton, MoreMenu, PlayPauseIcon } from '@/ui';
import type { PlayCollection } from './usePlayCollection';

interface GhostActionProps {
    label: string;
    icon: ReactNode;
    disabled: boolean;
    onClick: () => void;
}

function GhostAction({ label, icon, disabled, onClick }: GhostActionProps) {
    return <IconButton label={label} icon={icon} variant="ghost" round disabled={disabled} onClick={onClick} />;
}

interface CollectionActionsProps {
    playback: PlayCollection;
    playLabel: string;
    shuffle?: boolean;
    onDownload?: () => void;
    onAddToPlaylist?: () => void;
    like?: ReactNode;
    menu?: ReactNode;
    menuLabel?: string;
    children?: ReactNode;
    disabled?: boolean;
}

export function CollectionActions({
    playback,
    playLabel,
    shuffle = true,
    onDownload,
    onAddToPlaylist,
    like,
    menu,
    menuLabel,
    children,
    disabled = false,
}: CollectionActionsProps) {
    const { t } = useTranslation();
    return (
        <>
            <Button
                variant="primary"
                pill
                disabled={disabled}
                icon={<PlayPauseIcon playing={playback.playing} />}
                onClick={playback.toggle}
            >
                {playback.playing ? t('common.actions.pause') : playLabel}
            </Button>
            {shuffle && (
                <GhostAction
                    label={t('common.actions.shuffle')}
                    icon={<Shuffle />}
                    disabled={disabled}
                    onClick={() => void playback.play(true)}
                />
            )}
            {children}
            {onDownload && (
                <GhostAction
                    label={t('common.actions.download')}
                    icon={<Download />}
                    disabled={disabled}
                    onClick={onDownload}
                />
            )}
            {onAddToPlaylist && (
                <GhostAction
                    label={t('common.actions.addToPlaylist')}
                    icon={<ListPlus />}
                    disabled={disabled}
                    onClick={onAddToPlaylist}
                />
            )}
            {like}
            {menu && (
                <MoreMenu label={menuLabel ?? t('shared.collection.moreOptions')} variant="ghost" round>
                    {menu}
                </MoreMenu>
            )}
        </>
    );
}
