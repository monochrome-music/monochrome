import { Download, Heart, ListMusic } from 'lucide-react';
import type { Track } from '@/engine/types';
import { downloadTracks, likeTracks } from '@/features/shared';
import { useQueue } from '@/stores/queue';
import { toast } from '@/ui';
import type { Command } from './commands';
import { icon } from './icon';

const queueTracks = (): Track[] => useQueue.getState().items.map((entry) => entry.track);

const withQueue = (action: (tracks: Track[]) => Promise<void>) => () => {
    const tracks = queueTracks();
    if (tracks.length === 0) toast('Queue is empty');
    else void action(tracks);
};

export const queueCommands = (track: Track | null): Command[] => [
    ...(track
        ? [
              {
                  id: 'play:download',
                  label: 'Download current track',
                  group: 'Now playing',
                  keywords: 'download save current',
                  icon: icon(Download),
                  run: () => void downloadTracks([track]),
              },
          ]
        : []),
    {
        id: 'queue:like-all',
        label: 'Like all in queue',
        group: 'Queue',
        keywords: 'like all favorite heart',
        icon: icon(Heart),
        run: withQueue(likeTracks),
    },
    {
        id: 'queue:download',
        label: 'Download queue',
        group: 'Queue',
        keywords: 'download save all',
        icon: icon(ListMusic),
        run: withQueue(downloadTracks),
    },
];
