import { i18n } from '@/i18n';
import { usePlayer } from '@/stores/player';
import { toast } from '@/ui';

export const startSleepTimer = (minutes: number | 'track'): void => {
    usePlayer.getState().setSleepTimer(minutes);
    toast(minutes === 'track' ? i18n.t('player.sleep.stopAfterTrack') : i18n.t('player.sleep.set', { count: minutes }));
};

export const stopSleepTimer = (): void => {
    usePlayer.getState().setSleepTimer(null);
    toast(i18n.t('player.sleep.turnedOff'));
};
