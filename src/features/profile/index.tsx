import { useParams } from 'wouter';
import { getMyProfile, getProfile } from '@/engine/accounts/profile';
import { LoadError, NotFound, useQuery } from '@/features/shared';
import { useAuth } from '@/stores/auth';
import { openEditProfile } from './editProfileStore';
import { ProfileContent } from './ProfileContent';
import { ProfileSkeleton } from './ProfileSkeleton';

export default function ProfilePage() {
    const { username = '' } = useParams<{ username: string }>();
    const name = decodeURIComponent(username);
    const userId = useAuth((state) => state.user?.id ?? null);
    const profile = useQuery(`user:${name.toLowerCase()}`, () => getProfile(name));
    const mine = useQuery(userId ? `profile:${userId}` : null, () => getMyProfile());
    const own = mine.data?.username && mine.data.username.toLowerCase() === name.toLowerCase() ? mine.data : null;

    if (profile.data)
        return (
            <ProfileContent
                profile={profile.data}
                onEdit={
                    own
                        ? () =>
                              openEditProfile(own, () => {
                                  profile.reload();
                                  mine.reload();
                              })
                        : undefined
                }
            />
        );
    if (profile.loading) return <ProfileSkeleton />;
    if (profile.error) return <LoadError error={profile.error} what="Profile" onRetry={profile.reload} />;
    return <NotFound what="User" description={`No one goes by @${name}.`} />;
}
