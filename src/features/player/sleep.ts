import { usePlayer } from '@/stores/player';
import { toast } from '@/ui';

export const startSleepTimer = (minutes: number | 'track'): void => {
    usePlayer.getState().setSleepTimer(minutes);
    toast(minutes === 'track' ? 'Playback will stop after this track' : `Sleep timer set for ${minutes} minutes`);
};

export const stopSleepTimer = (): void => {
    usePlayer.getState().setSleepTimer(null);
    toast('Sleep timer turned off');
};
