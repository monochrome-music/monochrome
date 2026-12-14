import { Download, Heart, ListMusic } from 'lucide-react';
import type { Track } from '@/engine/types';
import { downloadTracks, likeTracks } from '@/features/shared';
import { i18n } from '@/i18n';
import { useQueue } from '@/stores/queue';
import { toast } from '@/ui';
import type { Command } from './commands';
import { icon } from './icon';

const queueTracks = (): Track[] => useQueue.getState().items.map((entry) => entry.track);

const withQueue = (action: (tracks: Track[]) => Promise<void>) => () => {
    const tracks = queueTracks();
    if (tracks.length === 0) toast(i18n.t('shell.palette.toasts.queueEmpty'));
    else void action(tracks);
};

export const queueCommands = (track: Track | null): Command[] => [
    ...(track
        ? [
              {
                  id: 'play:download',
                  label: i18n.t('shell.palette.commands.downloadTrack'),
                  group: i18n.t('shell.palette.groups.nowPlaying'),
                  keywords: i18n.t('shell.palette.keywords.downloadTrack'),
                  icon: icon(Download),
                  run: () => void downloadTracks([track]),
              },
          ]
        : []),
    {
        id: 'queue:like-all',
        label: i18n.t('shell.palette.commands.likeQueue'),
        group: i18n.t('shell.palette.groups.queue'),
        keywords: i18n.t('shell.palette.keywords.likeQueue'),
        icon: icon(Heart),
        run: withQueue(likeTracks),
    },
    {
        id: 'queue:download',
        label: i18n.t('shell.palette.commands.downloadQueue'),
        group: i18n.t('shell.palette.groups.queue'),
        keywords: i18n.t('shell.palette.keywords.downloadQueue'),
        icon: icon(ListMusic),
        run: withQueue(downloadTracks),
    },
];
