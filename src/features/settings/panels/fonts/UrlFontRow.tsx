import { useState, type FormEvent } from 'react';
import { getSettingValue, setSettingValue } from '@/stores/settings';
import { Button, Input } from '@/ui';
import { SettingRow } from '../../rows/SettingRow';
import rowStyles from '../../rows/Rows.module.css';
import styles from './Fonts.module.css';

const urlConfig = () => {
    const config = getSettingValue('fontConfig');
    return config.type === 'url' ? config : null;
};

export function UrlFontRow() {
    const [url, setUrl] = useState(() => urlConfig()?.url ?? '');
    const [name, setName] = useState(() => urlConfig()?.family ?? '');

    const apply = (event: FormEvent) => {
        event.preventDefault();
        setSettingValue('fontConfig', { type: 'url', family: name.trim() || 'CustomFont', url: url.trim() });
    };

    return (
        <SettingRow label="Font URL" description="Link to a .woff, .woff2, .ttf or .otf file" wide>
            <form className={styles.form} onSubmit={apply}>
                <Input
                    wrapperClassName={rowStyles.textInput}
                    aria-label="Font URL"
                    placeholder="https://example.com/font.woff2"
                    autoComplete="off"
                    spellCheck={false}
                    value={url}
                    onChange={(event) => setUrl(event.target.value)}
                />
                <Input
                    wrapperClassName={styles.nameInput}
                    aria-label="Font name"
                    placeholder="Name (optional)"
                    autoComplete="off"
                    spellCheck={false}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                />
                <Button type="submit" size="sm" disabled={!url.trim()}>
                    Apply
                </Button>
            </form>
        </SettingRow>
    );
}
