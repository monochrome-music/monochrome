import type { DraggableAttributes, UniqueIdentifier } from '@dnd-kit/core';
import { createContext, type CSSProperties, type KeyboardEvent } from 'react';

export type SortableId = UniqueIdentifier;

type NodeRef = (node: HTMLElement | null) => void;

export interface SortableItemProps {
    ref: NodeRef;
    style: CSSProperties;
    'data-dragging'?: '';
}

export type SortableHandleProps = DraggableAttributes & {
    ref: NodeRef;
    onKeyDownCapture: (event: KeyboardEvent<HTMLElement>) => void;
};

export const NudgeContext = createContext<(id: SortableId, step: number) => void>(() => undefined);
