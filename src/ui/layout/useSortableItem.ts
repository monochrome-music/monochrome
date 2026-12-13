import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useContext } from 'react';
import { NudgeContext, type SortableHandleProps, type SortableId, type SortableItemProps } from './sortableContext';

export function useSortableItem(id: SortableId) {
    const nudge = useContext(NudgeContext);
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id,
    });

    const itemProps: SortableItemProps = {
        ref: setNodeRef,
        style: { transform: CSS.Translate.toString(transform), transition, opacity: isDragging ? 0.4 : undefined },
        'data-dragging': isDragging ? '' : undefined,
    };

    const handleProps: SortableHandleProps = {
        ...listeners,
        ...attributes,
        ref: setActivatorNodeRef,
        onKeyDownCapture: (event) => {
            const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
            if (!step || !event.altKey) return;
            event.preventDefault();
            event.stopPropagation();
            nudge(id, step);
        },
    };

    return { itemProps, handleProps, dragging: isDragging };
}
