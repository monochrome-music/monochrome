import { useState } from 'react';
import { Button } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import { ShortcutsModal } from './ShortcutsModal';

export function ShortcutsRow() {
    const [open, setOpen] = useState(false);
    return (
        <SettingRow label="Keyboard Shortcuts" description="View and customize keyboard shortcuts">
            <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
                Customize
            </Button>
            <ShortcutsModal open={open} onClose={() => setOpen(false)} />
        </SettingRow>
    );
}
