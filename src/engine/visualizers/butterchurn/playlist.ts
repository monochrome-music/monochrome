export interface PresetPlaylist {
    step(direction: 1 | -1): number;
    select(index: number): void;
}

const shuffled = (size: number): number[] => {
    const indices = Array.from({ length: size }, (_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j] ?? j, indices[i] ?? i];
    }
    return indices;
};

export const createPresetPlaylist = (size: number, isRandom: () => boolean): PresetPlaylist => {
    let queue = shuffled(size);
    let queueIndex = 0;
    let current = 0;

    const stepRandom = (direction: 1 | -1): number => {
        queueIndex = (queueIndex + direction + size) % size;
        if (direction === 1 && queueIndex === 0) queue = shuffled(size);
        return queue[queueIndex] ?? 0;
    };

    return {
        step(direction) {
            current = isRandom() ? stepRandom(direction) : (current + direction + size) % size;
            return current;
        },
        select(index) {
            current = index;
            queueIndex = Math.max(0, queue.indexOf(index));
        },
    };
};
