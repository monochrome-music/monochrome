import { ImageOff, ImageUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CoverSaveError, NotAnImageError, resetCustomCover, setCustomCover, type CoverTarget } from '@/engine/covers';
import { i18n } from '@/i18n';
import type { MessageKey } from '@/i18n/keys';
import { useCovers } from '@/stores/customCovers';
import { MenuItem, toast } from '@/ui';

const failureMessage = (error: unknown): MessageKey => {
    if (error instanceof NotAnImageError) return 'shared.cover.notImage';
    if (error instanceof CoverSaveError && error.reason === 'full') return 'shared.customCover.storageFull';
    return 'shared.customCover.failed';
};

const save = async (target: CoverTarget, file: File): Promise<void> => {
    try {
        await setCustomCover(target, file);
        toast.success(i18n.t('shared.customCover.changed'), {
            description: i18n.t('shared.customCover.deviceOnly'),
        });
    } catch (error) {
        toast.error(i18n.t(failureMessage(error)));
    }
};

const reset = (target: CoverTarget): Promise<unknown> =>
    resetCustomCover(target)
        .then(() => toast(i18n.t('shared.customCover.restored')))
        .catch(() => toast.error(i18n.t('shared.customCover.failed')));

const chooseImage = (target: CoverTarget): void => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.hidden = true;
    input.addEventListener('cancel', () => input.remove());
    input.addEventListener('change', () => {
        const file = input.files?.[0];
        input.remove();
        if (file) void save(target, file);
    });
    document.body.append(input);
    input.click();
};

export function CustomCoverItems({ target }: { target: CoverTarget }) {
    const { t } = useTranslation();
    const custom = useCovers().isCustom(target);
    return (
        <>
            <MenuItem icon={<ImageUp />} onSelect={() => chooseImage(target)}>
                {t('shared.customCover.change')}
            </MenuItem>
            {custom && (
                <MenuItem icon={<ImageOff />} onSelect={() => void reset(target)}>
                    {t('shared.customCover.reset')}
                </MenuItem>
            )}
        </>
    );
}
