import { i18n } from '@/i18n';

const UPLOAD_URL = 'https://worker.uploads.monochrome.qzz.io/';
const IMAGE_URL = 'https://images.monochrome.qzz.io/';
const UPLOAD_KEY = 'if_youre_reading_this_fuck_off';

export const uploadCover = async (file: File): Promise<string> => {
    if (!file.type.startsWith('image/')) throw new Error(i18n.t('shared.cover.notImage'));
    const response = await fetch(`${UPLOAD_URL}${encodeURIComponent(file.name)}`, {
        method: 'PUT',
        headers: { 'x-api-key': UPLOAD_KEY, 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
    });
    if (response.status === 413) throw new Error(i18n.t('shared.cover.tooLarge'));
    if (!response.ok) throw new Error(i18n.t('shared.cover.failedStatus', { status: response.status }));
    return `${IMAGE_URL}${await response.text()}`;
};
