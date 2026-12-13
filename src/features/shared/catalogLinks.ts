import { useCallback, type MouseEvent } from 'react';
import { useLocation } from 'wouter';
import { catalogEntityId, isLegacyEntityId, type EntityKind } from '@/engine/api/entity-id';
import type { Id, Track } from '@/engine/types';
import { albumPath, artistPath } from './paths';

const PATHS: Record<EntityKind, (id: Id) => string> = { album: albumPath, artist: artistPath };

export const needsCatalogLookup = (track: Track, id: Id): boolean =>
    track.source.type === 'catalog' && isLegacyEntityId(id);

export function useCatalogNavigate() {
    const [, navigate] = useLocation();
    return useCallback(
        (track: Track, kind: EntityKind, id: Id) =>
            void catalogEntityId(track, kind, id).then((resolved) => navigate(PATHS[kind](resolved))),
        [navigate]
    );
}

export function useCatalogLinkClick() {
    const open = useCatalogNavigate();
    return useCallback(
        (track: Track, kind: EntityKind, id: Id | null | undefined) => {
            if (!id || !needsCatalogLookup(track, id)) return undefined;
            return (event: MouseEvent<HTMLAnchorElement>) => {
                event.preventDefault();
                open(track, kind, id);
            };
        },
        [open]
    );
}
