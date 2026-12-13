import { useState } from 'react';

type LikedView = 'list' | 'grid';

const KEY = 'libraryLikedTracksView';

const read = (): LikedView => (localStorage.getItem(KEY) === 'grid' ? 'grid' : 'list');

export function useLikedView(): [LikedView, (view: LikedView) => void] {
    const [view, setView] = useState(read);
    const update = (next: LikedView) => {
        localStorage.setItem(KEY, next);
        setView(next);
    };
    return [view, update];
}
