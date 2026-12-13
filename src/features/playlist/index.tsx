import { Redirect, useParams } from 'wouter';
import { userPlaylistPath } from '@/features/shared';

export default function PlaylistPage() {
    const { id = '' } = useParams<{ id: string }>();
    return <Redirect to={userPlaylistPath(id)} replace />;
}
