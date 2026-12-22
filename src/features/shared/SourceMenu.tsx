import { AudioLines } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SOURCE_KEYS, type SourceKey } from '@/engine/api/source-choice';
import { getPlayer } from '@/engine/playback/player';
import type { Track } from '@/engine/types';
import { useSources } from '@/stores/sources';
import { MenuItem, MenuSeparator, MenuSubmenu } from '@/ui';

export function SourceMenu({ track }: { track: Track }) {
    const { t } = useTranslation();
    const { chosen, served } = useSources();
    const current = chosen(track.id);
    const choose = (source: SourceKey | null) => getPlayer().chooseSource(track, source);
    return (
        <MenuSubmenu icon={<AudioLines />} label={t('shared.source.label')}>
            <MenuItem checked={!current} hint={served(track.id, 'auto')} onSelect={() => choose(null)}>
                {t('shared.source.automatic')}
            </MenuItem>
            <MenuSeparator />
            {SOURCE_KEYS.map((source) => (
                <MenuItem
                    key={source}
                    checked={current === source}
                    hint={served(track.id, source)}
                    onSelect={() => choose(source)}
                >
                    {t('shared.source.numbered', { number: SOURCE_KEYS.indexOf(source) + 1 })}
                </MenuItem>
            ))}
        </MenuSubmenu>
    );
}
