import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { withScheme } from '@/engine/accounts/config';
import { Button, Input } from '@/ui';
import { SettingRow } from '../rows/SettingRow';
import styles from './Panels.module.css';

const PB_KEY = 'monochrome-pocketbase-url';
const AUTH_KEY = 'monochrome-auth-url';
const LEGACY_KEYS = ['monochrome-appwrite-endpoint', 'monochrome-appwrite-project'];

const isUrl = (value: string): boolean => {
    if (!value.trim()) return true;
    try {
        return /^https?:$/.test(new URL(withScheme(value)).protocol);
    } catch {
        return false;
    }
};

const store = (key: string, value: string) => {
    const url = withScheme(value);
    if (url) localStorage.setItem(key, url);
    else localStorage.removeItem(key);
};

export function CustomDatabaseRow() {
    const { t } = useTranslation();
    const pbLocked = Boolean(window.__POCKETBASE_URL__);
    const authLocked = Boolean(window.__AUTH_URL__);
    const [pb, setPb] = useState(() => localStorage.getItem(PB_KEY) ?? '');
    const [auth, setAuth] = useState(
        () => localStorage.getItem(AUTH_KEY) ?? localStorage.getItem('monochrome-appwrite-endpoint') ?? ''
    );
    const [invalid, setInvalid] = useState(false);
    if (pbLocked && authLocked) return null;

    const save = () => {
        if (!isUrl(pb) || !isUrl(auth)) return setInvalid(true);
        if (!pbLocked) store(PB_KEY, pb);
        if (!authLocked) store(AUTH_KEY, auth);
        LEGACY_KEYS.forEach((key) => localStorage.removeItem(key));
        window.location.reload();
    };

    const reset = () => {
        [PB_KEY, AUTH_KEY, ...LEGACY_KEYS].forEach((key) => localStorage.removeItem(key));
        window.location.reload();
    };

    return (
        <SettingRow
            label={t('settings.system.customDatabase.label')}
            description={t('settings.system.customDatabase.description')}
        >
            <div className={styles.stack}>
                {!pbLocked && (
                    <Input
                        aria-label={t('settings.system.customDatabase.pocketbase')}
                        placeholder={t('settings.system.customDatabase.pocketbase')}
                        value={pb}
                        onChange={(event) => setPb(event.target.value)}
                    />
                )}
                {!authLocked && (
                    <Input
                        aria-label={t('settings.system.customDatabase.auth')}
                        placeholder={t('settings.system.customDatabase.auth')}
                        value={auth}
                        onChange={(event) => setAuth(event.target.value)}
                    />
                )}
                {invalid && (
                    <div role="alert" className={styles.hint}>
                        {t('settings.system.customDatabase.invalid')}
                    </div>
                )}
                <div className={styles.row}>
                    <Button size="sm" onClick={save}>
                        {t('settings.system.customDatabase.save')}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={reset}>
                        {t('settings.system.customDatabase.reset')}
                    </Button>
                </div>
            </div>
        </SettingRow>
    );
}
