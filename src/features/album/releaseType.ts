import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';

const TYPE_LABELS: Record<string, MessageKey> = {
    ALBUM: 'common.nouns.album',
    EP: 'common.nouns.ep',
    SINGLE: 'common.nouns.single',
    COMPILATION: 'common.nouns.compilation',
};

export const releaseTypeLabel = (type: string): string => {
    const key = TYPE_LABELS[type];
    return key ? i18n.t(key) : type;
};
