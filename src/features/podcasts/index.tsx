import { useParams } from 'wouter';
import { PodcastBrowse } from './PodcastBrowse';
import { PodcastDetail } from './PodcastDetail';

export default function PodcastsPage() {
    const { id } = useParams<{ id?: string }>();
    return id ? <PodcastDetail key={id} id={id} /> : <PodcastBrowse />;
}
