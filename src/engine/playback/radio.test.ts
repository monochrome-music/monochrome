import { describe, expect, it, vi } from 'vitest';
import type { Track } from '@/engine/types';
import { QueueModel } from './queue-model';
import { startRadio } from './radio';

vi.mock('./queue-actions', () => ({ wipeQueue: (core: { queue: QueueModel }) => core.queue.wipe() }));

const track = (id: string) => ({ id, title: id }) as Track;
const setup = () => {
    const queue = new QueueModel();
    queue.add([track('a'), track('b')], false);
    const core = { queue, track: track('a'), persistQueue: vi.fn(), notify: vi.fn() };
    const ext = {
        enableRadioFlag: vi.fn(),
        setArtistContext: vi.fn(),
        setRadioSeeds: vi.fn(),
        pickSeeds: vi.fn(async () => []),
        fetchRadio: vi.fn(async () => undefined),
    };
    return { queue, core, ext, play: vi.fn(async () => undefined), resume: vi.fn(async () => undefined) };
};

describe('startRadio', () => {
    it('keeps the current song playing', async () => {
        const { queue, core, ext, play, resume } = setup();
        await startRadio(core as never, ext as never, [track('a'), track('c')], play, resume);
        expect(play).not.toHaveBeenCalled();
        expect(queue.active.map((entry) => entry.track.id)).toEqual(['a', 'c']);
        expect(ext.fetchRadio).toHaveBeenCalledOnce();
    });

    it('starts over for a different song', async () => {
        const { core, ext, play, resume } = setup();
        await startRadio(core as never, ext as never, [track('z')], play, resume);
        expect(play).toHaveBeenCalledWith([track('z')]);
    });
});
