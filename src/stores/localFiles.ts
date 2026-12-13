import { create } from 'zustand';
import { localFilesSnapshot, subscribeLocalFiles, type LocalFilesSnapshot } from '@/engine/local/library';

export const useLocalFiles = create<LocalFilesSnapshot>(localFilesSnapshot);

subscribeLocalFiles(() => useLocalFiles.setState(localFilesSnapshot()));
