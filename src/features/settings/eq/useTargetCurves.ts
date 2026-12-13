import { useEffect, useState } from 'react';
import type { TargetCurve } from '@/engine/audio/autoeq-data';
import { loadAutoEqTargets } from '@/engine/audio/autoeq-importer';

export const useTargetCurves = (kind: 'TARGETS' | 'SPEAKER_TARGETS'): readonly TargetCurve[] => {
    const [targets, setTargets] = useState<readonly TargetCurve[]>([]);
    useEffect(() => {
        let alive = true;
        void loadAutoEqTargets().then((module) => {
            if (alive) setTargets(module[kind]);
        });
        return () => {
            alive = false;
        };
    }, [kind]);
    return targets;
};
