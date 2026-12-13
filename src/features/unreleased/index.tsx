import { useParams } from 'wouter';
import { TrackerArtists } from './TrackerArtists';
import { TrackerArtistPage } from './TrackerArtistPage';
import { TrackerProjectPage } from './TrackerProjectPage';

export default function UnreleasedPage() {
    const { sheetId, project } = useParams<{ sheetId?: string; project?: string }>();
    if (sheetId && project)
        return <TrackerProjectPage key={`${sheetId}/${project}`} sheetId={sheetId} name={project} />;
    if (sheetId) return <TrackerArtistPage key={sheetId} sheetId={sheetId} />;
    return <TrackerArtists />;
}
