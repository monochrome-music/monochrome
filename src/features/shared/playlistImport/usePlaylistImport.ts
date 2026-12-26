import { useEffect, useRef, useState } from 'react';
import type { ImportProgress } from '@/engine/import';
import { i18n } from '@/i18n';
import { holdBusy } from '@/lib/busy';
import { runImport, type ImportKind, type ImportOutcome } from './runImport';

export type CsvSource = 'spotify' | 'apple';

export interface ImportChoice {
    kind: ImportKind;
    file: File | null;
    url: string;
    csvSource: CsvSource;
    strictAlbumMatch: boolean;
    toLiked: boolean;
}

interface PlaylistImport {
    choice: ImportChoice;
    setChoice: (choice: ImportChoice) => void;
    progress: ImportProgress | null;
    run: () => Promise<ImportOutcome | null>;
}

const INITIAL: ImportChoice = {
    kind: 'link',
    file: null,
    url: '',
    csvSource: 'spotify',
    strictAlbumMatch: false,
    toLiked: false,
};

export const hasImport = ({ kind, file, url }: ImportChoice): boolean =>
    kind === 'link' ? url.trim() !== '' : file !== null;

const PROGRESS_MS = 120;

const throttled = (show: (progress: ImportProgress) => void) => {
    let shownAt = 0;
    return (progress: ImportProgress) => {
        const now = performance.now();
        if (now - shownAt < PROGRESS_MS && progress.current < progress.total) return;
        shownAt = now;
        show(progress);
    };
};

export function usePlaylistImport(): PlaylistImport {
    const [choice, setChoice] = useState<ImportChoice>(INITIAL);
    const [progress, setProgress] = useState<ImportProgress | null>(null);
    const controller = useRef<AbortController | null>(null);

    useEffect(() => () => controller.current?.abort(), []);

    const run = async () => {
        if (!hasImport(choice)) return null;
        controller.current = new AbortController();
        const release = holdBusy();
        const showProgress = throttled(setProgress);
        setProgress({
            current: 0,
            total: 0,
            label:
                choice.kind === 'link'
                    ? i18n.t('shared.import.link.reading')
                    : i18n.t('shared.import.reading', { format: choice.kind.toUpperCase() }),
            detail: '',
        });
        try {
            return await runImport(choice, showProgress, controller.current.signal);
        } finally {
            release();
            setProgress(null);
        }
    };

    return { choice, setChoice, progress, run };
}
