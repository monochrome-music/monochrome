import { useEffect, useRef, useState } from 'react';
import type { ImportProgress } from '@/engine/import';
import { i18n } from '@/i18n';
import { runImport, type ImportKind, type ImportOutcome } from './runImport';

export type CsvSource = 'spotify' | 'apple';

export interface ImportChoice {
    kind: ImportKind;
    file: File | null;
    csvSource: CsvSource | null;
    strictAlbumMatch: boolean;
}

interface PlaylistImport {
    choice: ImportChoice;
    setChoice: (choice: ImportChoice) => void;
    progress: ImportProgress | null;
    run: () => Promise<ImportOutcome | null>;
}

const INITIAL: ImportChoice = { kind: 'csv', file: null, csvSource: null, strictAlbumMatch: false };

export function usePlaylistImport(): PlaylistImport {
    const [choice, setChoice] = useState<ImportChoice>(INITIAL);
    const [progress, setProgress] = useState<ImportProgress | null>(null);
    const controller = useRef<AbortController | null>(null);

    useEffect(() => () => controller.current?.abort(), []);

    const run = async () => {
        const { file } = choice;
        if (!file) return null;
        controller.current = new AbortController();
        setProgress({
            current: 0,
            total: 0,
            label: i18n.t('shared.import.reading', { format: choice.kind.toUpperCase() }),
            detail: '',
        });
        try {
            return await runImport({ ...choice, file }, setProgress, controller.current.signal);
        } finally {
            setProgress(null);
        }
    };

    return { choice, setChoice, progress, run };
}
