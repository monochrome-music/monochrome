import { create } from 'zustand';
import { chosenSource, servedBySource, subscribeSources } from '@/engine/api/source-choice';

interface Sources {
    chosen: typeof chosenSource;
    served: typeof servedBySource;
}

const lookups = (): Sources => ({
    chosen: (id) => chosenSource(id),
    served: (id, source) => servedBySource(id, source),
});

export const useSources = create<Sources>(lookups);

subscribeSources(() => useSources.setState(lookups()));
