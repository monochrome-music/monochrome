import { getDownloadSettings, getFolderHandle, saveFolderHandle } from './settings';
import {
    fallbackWriter,
    folderWriter,
    hasWritePermission,
    individualWriter,
    isFileSystemWriteBroken,
    pickFolder,
    pickZipFile,
    zipBlobWriter,
    zipStreamWriter,
    type DownloadWriter,
} from './writers';

const canPickFolder = () => !isFileSystemWriteBroken() && 'showDirectoryPicker' in window;

const canStreamZip = () =>
    !isFileSystemWriteBroken() &&
    'showSaveFilePicker' in window &&
    typeof FileSystemFileHandle !== 'undefined' &&
    'createWritable' in FileSystemFileHandle.prototype;

const savedFolder = async (): Promise<FileSystemDirectoryHandle | null> => {
    const { bulkDownloadMethod, rememberBulkDownloadFolder } = getDownloadSettings();
    const local = bulkDownloadMethod === 'local';
    if (!local && !rememberBulkDownloadFolder) return null;
    const handle = await getFolderHandle(local ? 'local_folder_handle' : 'bulk_download_folder_handle');
    return (await hasWritePermission(handle)) ? handle : null;
};

const preferredFolder = async (): Promise<FileSystemDirectoryHandle | null> => {
    const { bulkDownloadMethod, rememberBulkDownloadFolder } = getDownloadSettings();
    if (!canPickFolder() || (bulkDownloadMethod !== 'folder' && bulkDownloadMethod !== 'local')) return null;
    const handle = await pickFolder(await savedFolder());
    if (bulkDownloadMethod === 'local') await saveFolderHandle('local_folder_handle', handle);
    else await saveFolderHandle('bulk_download_folder_handle', rememberBulkDownloadFolder ? handle : null);
    return handle;
};

export const prepareBulkWriter = async (folderName: string): Promise<DownloadWriter> => {
    const zipName = `${folderName.split('/').pop() || 'download'}.zip`;
    const fallback = () => zipBlobWriter(zipName);
    const folder = await preferredFolder();
    if (folder) return fallbackWriter(folderWriter(folder), fallback, true);
    const { bulkDownloadMethod, forceZipBlob } = getDownloadSettings();
    if (bulkDownloadMethod === 'individual') return individualWriter;
    if (!forceZipBlob && canStreamZip())
        return fallbackWriter(zipStreamWriter(await pickZipFile(zipName)), fallback, false);
    return fallback();
};

export const prepareSingleWriter = async (): Promise<DownloadWriter> => {
    const { downloadSinglesToFolder, bulkDownloadMethod } = getDownloadSettings();
    if (!downloadSinglesToFolder || !canPickFolder()) return individualWriter;
    const saved = await savedFolder();
    if (saved) return fallbackWriter(folderWriter(saved), () => individualWriter, true);
    if (bulkDownloadMethod !== 'folder') return individualWriter;
    const handle = await pickFolder(null).catch(() => null);
    if (!handle) return individualWriter;
    if (getDownloadSettings().rememberBulkDownloadFolder) await saveFolderHandle('bulk_download_folder_handle', handle);
    return fallbackWriter(folderWriter(handle), () => individualWriter, true);
};
