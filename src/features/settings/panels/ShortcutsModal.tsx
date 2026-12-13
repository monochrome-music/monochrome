import { RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { DEFAULT_SHORTCUTS, type Shortcut, type ShortcutAction } from '@/engine/storage/shortcuts-schema';
import { useSettingState } from '@/stores/settings';
import { Button, IconButton, Kbd, Modal } from '@/ui';
import styles from './Panels.module.css';
import { fromKeyboardEvent, sameShortcut, shortcutParts } from './shortcutKeys';

const FIXED: readonly ShortcutAction[] = ['multiSelectToggle', 'multiSelectRange'];
const ACTIONS = Object.keys(DEFAULT_SHORTCUTS) as ShortcutAction[];

interface ShortcutItemProps {
    action: ShortcutAction;
    shortcut: Shortcut;
    recording: boolean;
    onRecord: () => void;
    onReset: () => void;
}

function ShortcutItem({ action, shortcut, recording, onRecord, onReset }: ShortcutItemProps) {
    const { description } = DEFAULT_SHORTCUTS[action];
    return (
        <li className={styles.listItem}>
            <span className={styles.grow}>{description}</span>
            <Button
                variant={recording ? 'primary' : 'ghost'}
                size="sm"
                disabled={FIXED.includes(action)}
                aria-label={`Change shortcut for ${description}`}
                onClick={onRecord}
            >
                {recording ? (
                    'Press keys…'
                ) : (
                    <span className={styles.keys}>
                        {shortcutParts(shortcut).map((part) => (
                            <Kbd key={part}>{part}</Kbd>
                        ))}
                    </span>
                )}
            </Button>
            <IconButton
                label={`Reset ${description}`}
                icon={<RotateCcw />}
                size="sm"
                disabled={sameShortcut(shortcut, DEFAULT_SHORTCUTS[action])}
                onClick={onReset}
            />
        </li>
    );
}

export function ShortcutsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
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
            title="Keyboard Shortcuts"
            description="Click a shortcut, then press the new key combination. Esc cancels."
            size="lg"
            dismissible={!recording}
            footer={
                <Button variant="secondary" icon={<RotateCcw />} onClick={() => setShortcuts({ ...DEFAULT_SHORTCUTS })}>
                    Reset All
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
