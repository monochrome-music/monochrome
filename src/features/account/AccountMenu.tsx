import { LogOut, Mail, Settings, User } from 'lucide-react';
import { siDiscord, siGithub, siGoogle } from 'simple-icons';
import { useLocation } from 'wouter';
import type { AuthProvider } from '@/engine/accounts/auth';
import { getMyProfile } from '@/engine/accounts/profile';
import type { AuthUser } from '@/engine/types';
import { useQuery } from '@/features/shared';
import { useAuth } from '@/stores/auth';
import { Avatar, BrandIcon, Menu, MenuItem, MenuLabel, MenuSeparator, toast } from '@/ui';
import styles from './AccountMenu.module.css';
import { openEmailAuth } from './emailAuthStore';

const PROVIDERS: readonly { id: AuthProvider; label: string; icon: typeof siDiscord; available: boolean }[] = [
    { id: 'discord', label: 'Discord', icon: siDiscord, available: true },
    { id: 'google', label: 'Google', icon: siGoogle, available: false },
    { id: 'github', label: 'GitHub', icon: siGithub, available: false },
];

const signIn = (provider: AuthProvider) =>
    useAuth
        .getState()
        .signIn(provider)
        .catch((error: unknown) => toast.error('Sign-in failed', { description: String(error) }));

function SignedInItems({ user }: { user: AuthUser }) {
    const [, navigate] = useLocation();
    const profile = useQuery(`profile:${user.id}`, () => getMyProfile());
    const username = profile.data?.username;
    const name = profile.data?.displayName || user.name;
    return (
        <>
            <div className={styles.head}>
                <Avatar src={profile.data?.avatarUrl ?? user.image} name={name} size="lg" />
                <div className={styles.identity}>
                    <span className={styles.name}>{name}</span>
                    <span className={styles.sub}>{username ? `@${username}` : (user.email ?? 'Signed in')}</span>
                </div>
            </div>
            <MenuSeparator />
            <MenuItem icon={<User />} onSelect={() => navigate(username ? `/user/@${username}` : '/account')}>
                My profile
            </MenuItem>
            <MenuItem icon={<Settings />} onSelect={() => navigate('/settings')}>
                Settings
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<LogOut />} danger onSelect={() => void useAuth.getState().signOut()}>
                Sign out
            </MenuItem>
        </>
    );
}

function SignedOutItems() {
    const [, navigate] = useLocation();
    return (
        <>
            <MenuLabel>Connect with</MenuLabel>
            {PROVIDERS.map((provider) => (
                <MenuItem
                    key={provider.id}
                    icon={<BrandIcon icon={provider.icon} />}
                    disabled={!provider.available}
                    hint={provider.available ? undefined : 'Unavailable'}
                    onSelect={() => void signIn(provider.id)}
                >
                    {provider.label}
                </MenuItem>
            ))}
            <MenuItem icon={<Mail />} onSelect={openEmailAuth}>
                Email
            </MenuItem>
            <MenuSeparator />
            <MenuItem icon={<Settings />} onSelect={() => navigate('/settings')}>
                Settings
            </MenuItem>
        </>
    );
}

export function AccountMenu() {
    const user = useAuth((state) => state.user);
    const status = useAuth((state) => state.status);
    return (
        <Menu
            label="Account"
            placement="bottom-end"
            trigger={(props) => (
                <button
                    {...props}
                    type="button"
                    className={styles.trigger}
                    aria-label={user ? `Account: ${user.name}` : 'Account'}
                    aria-busy={status === 'loading' || undefined}
                >
                    {user ? <Avatar src={user.image} name={user.name} size="md" /> : <User />}
                </button>
            )}
        >
            {user ? <SignedInItems user={user} /> : <SignedOutItems />}
        </Menu>
    );
}
