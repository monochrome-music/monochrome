import { useState, type FormEvent } from 'react';
import { useScrobble } from '@/stores/scrobble';
import { Button, Input } from '@/ui';
import styles from './Panels.module.css';

export function LastfmPasswordLogin() {
    const fallback = useScrobble((state) => state.lastfmPasswordFallback);
    const connected = useScrobble((state) => state.services.lastfm.connected);
    const busy = useScrobble((state) => state.services.lastfm.phase !== 'idle');
    const login = useScrobble((state) => state.loginLastfm);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');

    if (!fallback || connected) return null;

    const submit = (event: FormEvent) => {
        event.preventDefault();
        void login(username.trim(), password).then(() => setPassword(''));
    };

    return (
        <form className={styles.stack} onSubmit={submit}>
            <div>
                <div className={styles.label}>Sign in with password</div>
                <div className={styles.hint}>Authorization didn't finish. Sign in to Last.fm directly instead.</div>
            </div>
            <div className={styles.row}>
                <Input
                    aria-label="Last.fm username"
                    placeholder="Username"
                    autoComplete="username"
                    wrapperClassName={styles.grow}
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                />
                <Input
                    aria-label="Last.fm password"
                    placeholder="Password"
                    type="password"
                    autoComplete="current-password"
                    wrapperClassName={styles.grow}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                />
                <Button type="submit" size="sm" loading={busy} disabled={!username.trim() || !password}>
                    Sign In
                </Button>
            </div>
        </form>
    );
}
