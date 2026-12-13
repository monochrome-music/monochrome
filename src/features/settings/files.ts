export const downloadFile = (filename: string, content: string, type: string): void => {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
};

export const pickFile = (accept: string): Promise<File | null> =>
    new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = accept;
        input.addEventListener('change', () => resolve(input.files?.[0] ?? null));
        input.addEventListener('cancel', () => resolve(null));
        input.click();
    });

export const pickTextFile = async (accept: string): Promise<string | null> => {
    const file = await pickFile(accept);
    return file ? file.text().catch(() => null) : null;
};

export const today = (): string => new Date().toISOString().slice(0, 10);
