import { getTrackerArtists, getTrackerProject } from '@/engine/api/unreleased';
import type { TrackerEra } from '@/engine/tracker-types';
import type { Track } from '@/engine/types';
import { useQuery, type PlaySource } from '@/features/shared';

export const availableTracks = (tracks: readonly Track[]): Track[] => tracks.filter((track) => !track.unavailable);

export const eraSource = (sheetId: string, era: TrackerEra): PlaySource => ({ key: `tracker:${sheetId}:${era.name}` });

export const eraSubtitle = (era: TrackerEra): string =>
    [era.timeline, `${era.tracks.length} track${era.tracks.length === 1 ? '' : 's'}`].filter(Boolean).join(' • ');

export const useTrackerArtists = () => useQuery('tracker:artists', (signal) => getTrackerArtists({ signal }));

export const useTrackerProject = (sheetId: string) =>
    useQuery(`tracker:project:${sheetId}`, (signal) => getTrackerProject(sheetId, { signal }));
