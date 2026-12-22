const MAX_SIZE = 1280;
const QUALITY = 0.9;

export class NotAnImageError extends Error {}

export interface Crop {
    x: number;
    y: number;
    side: number;
    size: number;
}

export const squareCrop = (width: number, height: number, max = MAX_SIZE): Crop => {
    const side = Math.min(width, height);
    return { x: (width - side) / 2, y: (height - side) / 2, side, size: Math.max(1, Math.min(max, Math.round(side))) };
};

const decode = async (blob: Blob): Promise<HTMLImageElement> => {
    const url = URL.createObjectURL(blob);
    try {
        const image = new Image();
        image.src = url;
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight) throw new NotAnImageError();
        return image;
    } catch (cause) {
        throw new NotAnImageError('Unreadable image', { cause });
    } finally {
        URL.revokeObjectURL(url);
    }
};

export const prepareCover = async (blob: Blob): Promise<Blob> => {
    const image = await decode(blob);
    const { x, y, side, size } = squareCrop(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) throw new NotAnImageError();
    context.fillStyle = '#fff';
    context.fillRect(0, 0, size, size);
    context.imageSmoothingQuality = 'high';
    context.drawImage(image, x, y, side, side, 0, 0, size, size);
    return new Promise((resolve, reject) =>
        canvas.toBlob((result) => (result ? resolve(result) : reject(new NotAnImageError())), 'image/jpeg', QUALITY)
    );
};
