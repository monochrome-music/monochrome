import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { chooseDownloadsFolder, prepareBulkWriter } from './destination';
import { getDownloadSettings, getFolderHandle, saveFolderHandle, updateDownloadSettings } from './settings';

const folder = (name: string, permission: PermissionState = 'granted') =>
    ({
        name,
        kind: 'directory',
        queryPermission: async () => permission,
        requestPermission: async () => permission,
    }) as unknown as FileSystemDirectoryHandle;

const stored = new Map<string, unknown>();
vi.mock('@/engine/storage/idb', () => ({
    getOne: async (_: string, key: string) => stored.get(key),
    putOne: async (_: string, value: unknown, key: string) => void stored.set(key, value),
}));

const picker = vi.fn<(options: { id: string }) => Promise<FileSystemDirectoryHandle>>();

beforeEach(async () => {
    stored.clear();
    vi.stubGlobal('showDirectoryPicker', picker);
    Object.assign(window, { showDirectoryPicker: picker });
    await updateDownloadSettings({
        bulkDownloadMethod: 'zip',
        rememberBulkDownloadFolder: false,
        downloadSinglesToFolder: false,
    });
});

afterEach(() => {
    picker.mockReset();
    vi.unstubAllGlobals();
});

describe('download and media folders', () => {
    test('choosing a downloads folder leaves the media folder alone and turns it on', async () => {
        const media = folder('Music');
        await saveFolderHandle('local_folder_handle', media);
        await updateDownloadSettings({ bulkDownloadMethod: 'local' });
        const downloads = folder('Downloads');
        picker.mockResolvedValue(downloads);
        await chooseDownloadsFolder();
        expect(await getFolderHandle('local_folder_handle')).toBe(media);
        expect(await getFolderHandle('bulk_download_folder_handle')).toBe(downloads);
        expect(getDownloadSettings()).toMatchObject({
            bulkDownloadMethod: 'folder',
            rememberBulkDownloadFolder: true,
            downloadSinglesToFolder: true,
        });
    });

    test('changing the folder keeps the singles preference', async () => {
        await updateDownloadSettings({ bulkDownloadMethod: 'folder', rememberBulkDownloadFolder: true });
        picker.mockResolvedValue(folder('Next'));
        await chooseDownloadsFolder();
        expect(getDownloadSettings().downloadSinglesToFolder).toBe(false);
    });

    test('existing local media users keep downloading into the media folder', async () => {
        await saveFolderHandle('local_folder_handle', folder('Music'));
        await updateDownloadSettings({ bulkDownloadMethod: 'local' });
        await prepareBulkWriter('Album');
        expect(picker).not.toHaveBeenCalled();
    });

    test('a one-off download folder never replaces the media folder', async () => {
        const media = folder('Music', 'denied');
        await saveFolderHandle('local_folder_handle', media);
        await updateDownloadSettings({ bulkDownloadMethod: 'local' });
        picker.mockResolvedValue(folder('Elsewhere'));
        await prepareBulkWriter('Album');
        expect(picker).toHaveBeenCalledTimes(1);
        expect(await getFolderHandle('local_folder_handle')).toBe(media);
    });

    test('cancelling the picker changes nothing', async () => {
        picker.mockRejectedValue(new DOMException('cancelled', 'AbortError'));
        await expect(chooseDownloadsFolder()).rejects.toMatchObject({ name: 'AbortError' });
        expect(stored.has('bulk_download_folder_handle')).toBe(false);
        expect(getDownloadSettings().bulkDownloadMethod).toBe('zip');
    });
});
