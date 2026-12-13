const UPLOAD_URL = 'https://worker.uploads.monochrome.qzz.io/';
const IMAGE_URL = 'https://images.monochrome.qzz.io/';
const UPLOAD_KEY = 'if_youre_reading_this_fuck_off';

export const uploadCover = async (file: File): Promise<string> => {
    if (!file.type.startsWith('image/')) throw new Error('Please select an image file');
    const response = await fetch(`${UPLOAD_URL}${encodeURIComponent(file.name)}`, {
        method: 'PUT',
        headers: { 'x-api-key': UPLOAD_KEY, 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
    });
    if (response.status === 413) throw new Error('File exceeds 10MB');
    if (!response.ok) throw new Error(`Upload failed: ${response.status}`);
    return `${IMAGE_URL}${await response.text()}`;
};
