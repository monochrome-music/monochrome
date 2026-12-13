import { Download, Heart, ListPlus, LogOut, Settings, Share2, User } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/ui/controls/Button';
import { IconButton } from '@/ui/controls/IconButton';
import { Input } from '@/ui/controls/Input';
import { Card } from '@/ui/display/Card';
import { confirm } from '@/ui/overlay/confirmStore';
import { ContextMenu } from '@/ui/overlay/ContextMenu';
import { Drawer } from '@/ui/overlay/Drawer';
import { Menu } from '@/ui/overlay/Menu';
import { MenuItem, MenuLabel, MenuSeparator } from '@/ui/overlay/MenuItem';
import { Modal } from '@/ui/overlay/Modal';
import { PanelHeader } from '@/ui/overlay/PanelHeader';
import { toast } from '@/ui/overlay/toastStore';
import { Tooltip } from '@/ui/overlay/Tooltip';
import { useContextMenu } from '@/ui/overlay/useContextMenu';
import { Section } from '@/ui/page/Section';
import { useLayout } from '../layoutStore';
import { SidePanelSlot } from '../slots';
import { Group } from './Group';
import styles from './Kitchen.module.css';

function MenusGroup() {
    const [shuffle, setShuffle] = useState(true);
    const contextMenu = useContextMenu();

    return (
        <Group title="Menus">
            <Menu
                label="Account"
                placement="bottom-end"
                trigger={(props) => <IconButton {...props} label="Account" icon={<User />} variant="outline" round />}
            >
                <MenuLabel>Signed in as ada</MenuLabel>
                <MenuItem icon={<User />}>Profile</MenuItem>
                <MenuItem icon={<Settings />} hint="⌘,">
                    Settings
                </MenuItem>
                <MenuItem icon={<Heart />} checked={shuffle} onSelect={() => setShuffle(!shuffle)} keepOpen>
                    Keep open toggle
                </MenuItem>
                <MenuItem icon={<Download />} disabled>
                    Disabled
                </MenuItem>
                <MenuSeparator />
                <MenuItem icon={<LogOut />} danger>
                    Sign out
                </MenuItem>
            </Menu>
            <Card padding="lg" onContextMenu={contextMenu.onContextMenu}>
                Right-click this card
            </Card>
            <ContextMenu state={contextMenu} label="Track options">
                <MenuItem icon={<ListPlus />}>Add to queue</MenuItem>
                <MenuItem icon={<Share2 />} onSelect={() => toast('Link copied')}>
                    Copy link
                </MenuItem>
            </ContextMenu>
            <Tooltip content="Tooltips appear on hover and focus">
                <Button variant="ghost">Hover me</Button>
            </Tooltip>
        </Group>
    );
}

function ToastsGroup() {
    return (
        <Group title="Toasts">
            <Button onClick={() => toast('Added to queue')}>Default</Button>
            <Button onClick={() => toast.success('Saved', { description: 'Settings were updated.' })}>Success</Button>
            <Button onClick={() => toast.error('Playback failed', { description: 'Trying another source.' })}>
                Error
            </Button>
            <Button
                onClick={() => toast.warning('Removed from library', { action: { label: 'Undo', onClick: () => {} } })}
            >
                With action
            </Button>
        </Group>
    );
}

export function OverlayDemo() {
    const [modal, setModal] = useState<'sm' | 'md' | 'lg' | null>(null);
    const [drawer, setDrawer] = useState(false);
    const toggleSidePanel = useLayout((state) => state.toggleSidePanel);
    const closeSidePanel = useLayout((state) => state.closeSidePanel);

    const askDelete = async () => {
        const confirmed = await confirm({
            title: 'Delete playlist?',
            description: 'This removes it from your library for good.',
            confirmLabel: 'Delete',
            danger: true,
        });
        if (confirmed) toast.success('Playlist deleted');
    };

    return (
        <Section title="Overlays" id="overlays">
            <MenusGroup />
            <Group title="Dialogs and panels">
                <Button onClick={() => setModal('sm')}>Small modal</Button>
                <Button onClick={() => setModal('md')}>Modal with form</Button>
                <Button onClick={() => setModal('lg')}>Large modal</Button>
                <Button variant="danger" onClick={askDelete}>
                    Confirm dialog
                </Button>
                <Button onClick={() => setDrawer(true)}>Drawer</Button>
                <Button onClick={() => toggleSidePanel('kitchen')}>Toggle side panel</Button>
            </Group>
            <ToastsGroup />
            <Modal
                open={modal !== null}
                onClose={() => setModal(null)}
                size={modal ?? 'md'}
                title={modal === 'md' ? 'Create playlist' : 'Modal title'}
                description={modal === 'md' ? 'Give your playlist a name.' : 'Supporting description text.'}
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setModal(null)}>
                            Cancel
                        </Button>
                        <Button variant="primary" onClick={() => setModal(null)}>
                            Save
                        </Button>
                    </>
                }
            >
                {modal === 'md' ? <Input placeholder="Playlist name" data-autofocus /> : 'Modal body content.'}
            </Modal>
            <Drawer open={drawer} onClose={() => setDrawer(false)} title="Drawer" side="right">
                <p className={styles.panelBody}>Drawer content.</p>
            </Drawer>
            <SidePanelSlot view="kitchen">
                <PanelHeader title="Side panel" onClose={closeSidePanel} />
                <p className={styles.panelBody}>Queue and lyrics mount here.</p>
            </SidePanelSlot>
        </Section>
    );
}
