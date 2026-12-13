import { Download, ListPlus, Shuffle } from 'lucide-react';
import type { ReactNode } from 'react';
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
    menuLabel = 'More options',
    children,
    disabled = false,
}: CollectionActionsProps) {
    return (
        <>
            <Button
                variant="primary"
                pill
                disabled={disabled}
                icon={<PlayPauseIcon playing={playback.playing} />}
                onClick={playback.toggle}
            >
                {playback.playing ? 'Pause' : playLabel}
            </Button>
            {shuffle && (
                <GhostAction
                    label="Shuffle"
                    icon={<Shuffle />}
                    disabled={disabled}
                    onClick={() => void playback.play(true)}
                />
            )}
            {children}
            {onDownload && (
                <GhostAction label="Download" icon={<Download />} disabled={disabled} onClick={onDownload} />
            )}
            {onAddToPlaylist && (
                <GhostAction
                    label="Add to playlist"
                    icon={<ListPlus />}
                    disabled={disabled}
                    onClick={onAddToPlaylist}
                />
            )}
            {like}
            {menu && (
                <MoreMenu label={menuLabel} variant="ghost" round>
                    {menu}
                </MoreMenu>
            )}
        </>
    );
}
