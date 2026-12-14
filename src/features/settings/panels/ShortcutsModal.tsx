import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEFAULT_SHORTCUTS, type Shortcut, type ShortcutAction } from '@/engine/storage/shortcuts-schema';
import type { MessageKey } from '@/i18n/keys';
import { useSettingState } from '@/stores/settings';
import { Button, IconButton, Kbd, Modal } from '@/ui';
import styles from './Panels.module.css';
import { fromKeyboardEvent, sameShortcut, shortcutParts } from './shortcutKeys';

const FIXED: readonly ShortcutAction[] = ['multiSelectToggle', 'multiSelectRange'];
const ACTIONS = Object.keys(DEFAULT_SHORTCUTS) as ShortcutAction[];

const ACTION_LABELS: Record<ShortcutAction, MessageKey> = {
    playPause: 'settings.system.shortcuts.actions.playPause',
    seekForward: 'settings.system.shortcuts.actions.seekForward',
    seekBackward: 'settings.system.shortcuts.actions.seekBackward',
    nextTrack: 'settings.system.shortcuts.actions.nextTrack',
    previousTrack: 'settings.system.shortcuts.actions.previousTrack',
    volumeUp: 'settings.system.shortcuts.actions.volumeUp',
    volumeDown: 'settings.system.shortcuts.actions.volumeDown',
    mute: 'settings.system.shortcuts.actions.mute',
    shuffle: 'settings.system.shortcuts.actions.shuffle',
    repeat: 'settings.system.shortcuts.actions.repeat',
    queue: 'settings.system.shortcuts.actions.queue',
    lyrics: 'settings.system.shortcuts.actions.lyrics',
    search: 'settings.system.shortcuts.actions.search',
    escape: 'settings.system.shortcuts.actions.escape',
    visualizerNext: 'settings.system.shortcuts.actions.visualizerNext',
    visualizerPrev: 'settings.system.shortcuts.actions.visualizerPrev',
    visualizerCycle: 'settings.system.shortcuts.actions.visualizerCycle',
    multiSelectToggle: 'settings.system.shortcuts.actions.multiSelectToggle',
    multiSelectRange: 'settings.system.shortcuts.actions.multiSelectRange',
};

interface ShortcutItemProps {
    action: ShortcutAction;
    shortcut: Shortcut;
    recording: boolean;
    onRecord: () => void;
    onReset: () => void;
}

function ShortcutItem({ action, shortcut, recording, onRecord, onReset }: ShortcutItemProps) {
    const { t } = useTranslation();
    const description = t(ACTION_LABELS[action]);
    return (
        <li className={styles.listItem}>
            <span className={styles.grow}>{description}</span>
            <Button
                variant={recording ? 'primary' : 'ghost'}
                size="sm"
                disabled={FIXED.includes(action)}
                aria-label={t('settings.system.shortcuts.change', { action: description })}
                onClick={onRecord}
            >
                {recording ? (
                    t('settings.system.shortcuts.pressKeys')
                ) : (
                    <span className={styles.keys}>
                        {shortcutParts(shortcut).map((part) => (
                            <Kbd key={part}>{part}</Kbd>
                        ))}
                    </span>
                )}
            </Button>
            <IconButton
                label={t('settings.system.shortcuts.resetOne', { action: description })}
                icon={<RotateCcw />}
                size="sm"
                disabled={sameShortcut(shortcut, DEFAULT_SHORTCUTS[action])}
                onClick={onReset}
            />
        </li>
    );
}

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
    const { t } = useTranslation();
    const [shortcuts, setShortcuts] = useSettingState('keyboardShortcuts');
    const [recording, setRecording] = useState<ShortcutAction | null>(null);

    useEffect(() => {
        if (!recording) return;
        const onKeyDown = (event: KeyboardEvent) => {
            event.preventDefault();
            event.stopImmediatePropagation();
            if (event.key === 'Escape') return setRecording(null);
            const combo = fromKeyboardEvent(event);
            if (!combo) return;
            setShortcuts({ ...shortcuts, [recording]: { ...shortcuts[recording], ...combo } });
            setRecording(null);
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [recording, shortcuts, setShortcuts]);

    const close = () => {
        setRecording(null);
        onClose();
    };

    return (
        <Modal
            open={open}
            onClose={close}
            title={t('settings.system.shortcuts.label')}
            description={t('settings.system.shortcuts.help')}
            size="lg"
            dismissible={!recording}
            footer={
                <Button variant="secondary" icon={<RotateCcw />} onClick={() => setShortcuts({ ...DEFAULT_SHORTCUTS })}>
                    {t('settings.system.shortcuts.resetAll')}
                </Button>
            }
        >
            <ul className={styles.list}>
                {ACTIONS.map((action) => (
                    <ShortcutItem
                        key={action}
                        action={action}
                        shortcut={shortcuts[action]}
                        recording={recording === action}
                        onRecord={() => setRecording(recording === action ? null : action)}
                        onReset={() => setShortcuts({ ...shortcuts, [action]: { ...DEFAULT_SHORTCUTS[action] } })}
                    />
                ))}
            </ul>
        </Modal>
    );
}
