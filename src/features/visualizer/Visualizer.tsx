import clsx from 'clsx';
import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { createVisualizer, type VisualizerHandle } from '@/engine/visualizers';
import { usePlayer } from '@/stores/player';
import { useSetting } from '@/stores/settings';
import { registerVisualizer, requestAnalyser, useAnalyser } from './controls';
import styles from './Visualizer.module.css';

const playerVolume = () => {
    const { muted, volume } = usePlayer.getState();
    return muted ? 0 : volume;
};

function VisualizerCanvas({ analyser, cover }: { analyser: AnalyserNode; cover: string | null }) {
    const container = useRef<HTMLDivElement>(null);
    const [handle, setHandle] = useState<VisualizerHandle | null>(null);
    const [ready, setReady] = useState(false);
    const preset = useSetting('visualizerPreset');
    const dim = useSetting('visualizerDimAmount');

    useEffect(() => {
        const element = container.current;
        if (!element) return;
        const created = createVisualizer(element, analyser, { getVolume: playerVolume, onActiveChange: setReady });
        const observer = new ResizeObserver(() => created.resize(element.clientWidth, element.clientHeight));
        observer.observe(element);
        registerVisualizer(created);
        queueMicrotask(() => setHandle(created));
        return () => {
            observer.disconnect();
            registerVisualizer(null);
            created.destroy();
        };
    }, [analyser]);

    useEffect(() => {
        handle?.setPreset(preset);
    }, [handle, preset]);

    useEffect(() => {
        handle?.setCover(cover);
    }, [handle, cover]);

    return (
        <div
            ref={container}
            className={clsx(styles.canvas, ready && styles.ready)}
            style={{ '--visualizer-dim': dim } as CSSProperties}
            aria-hidden="true"
        />
    );
}

export function Visualizer({ cover }: { cover: string | null }) {
    const enabled = useSetting('visualizer');
    const accepted = useSetting('epilepsyWarningDismissed');
    const analyser = useAnalyser();
    const wanted = enabled && accepted;
    useEffect(() => (wanted ? requestAnalyser() : undefined), [wanted]);
    if (!wanted || !analyser) return null;
    return <VisualizerCanvas analyser={analyser} cover={cover} />;
}
