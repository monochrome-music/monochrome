import { SOURCE_KEYS, type SourceKey } from '@/engine/api/source-choice';
import { i18n } from '@/i18n';

export const sourceName = (source: SourceKey): string =>
    i18n.t('shared.source.numbered', { number: SOURCE_KEYS.indexOf(source) + 1 });
