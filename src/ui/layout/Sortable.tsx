import {
    closestCenter,
    defaultDropAnimationSideEffects,
    DndContext,
    DragOverlay,
    type DragEndEvent,
    type DragStartEvent,
    type DropAnimation,
    KeyboardSensor,
    MeasuringStrategy,
    MouseSensor,
    TouchSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import clsx from 'clsx';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { NudgeContext, type SortableId } from './sortableContext';
import { nudgeTarget } from './sortOrder';
import styles from './Sortable.module.css';

interface SortableListProps {
    items: readonly SortableId[];
    onReorder: (from: number, to: number) => void;
    renderOverlay?: (index: number) => ReactNode;
    overlayClassName?: string;
    onActiveChange?: (index: number | null) => void;
    children: ReactNode;
}

const MODIFIERS = [restrictToVerticalAxis];
const MEASURING = { droppable: { strategy: MeasuringStrategy.Always } };

const DROP_ANIMATION: DropAnimation = {
    duration: 220,
    easing: 'cubic-bezier(0.2, 0, 0, 1)',
    sideEffects: defaultDropAnimationSideEffects({ className: { active: styles.placeholder } }),
};

export function SortableList({
    items,
    onReorder,
    renderOverlay,
    overlayClassName,
    onActiveChange,
    children,
}: SortableListProps) {
    const [active, setActive] = useState<SortableId | null>(null);
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    );
    const ids = useMemo(() => [...items], [items]);
    const dragging = active !== null;

    useEffect(() => {
        if (!dragging) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') event.preventDefault();
        };
        window.addEventListener('keydown', onKeyDown, true);
        return () => window.removeEventListener('keydown', onKeyDown, true);
    }, [dragging]);
    const activeIndex = active === null ? -1 : items.indexOf(active);

    const settle = (index: number | null) => {
        setActive(index === null ? null : (items[index] ?? null));
        onActiveChange?.(index);
    };

    const onDragStart = ({ active: started }: DragStartEvent) => {
        const index = items.indexOf(started.id);
        settle(index < 0 ? null : index);
    };

    const onDragEnd = ({ active: ended, over }: DragEndEvent) => {
        settle(null);
        if (!over) return;
        const from = items.indexOf(ended.id);
        const to = items.indexOf(over.id);
        if (from >= 0 && to >= 0 && from !== to) onReorder(from, to);
    };

    const nudge = (id: SortableId, step: number) => {
        const from = items.indexOf(id);
        const to = nudgeTarget(from, step, items.length);
        if (to !== null) onReorder(from, to);
    };

    return (
        <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            modifiers={MODIFIERS}
            measuring={MEASURING}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragCancel={() => settle(null)}
        >
            <NudgeContext value={nudge}>
                <SortableContext items={ids} strategy={verticalListSortingStrategy}>
                    {children}
                </SortableContext>
            </NudgeContext>
            {renderOverlay &&
                createPortal(
                    <DragOverlay dropAnimation={DROP_ANIMATION} zIndex={1000}>
                        {activeIndex >= 0 && (
                            <div aria-hidden className={clsx(styles.overlay, overlayClassName)}>
                                {renderOverlay(activeIndex)}
                            </div>
                        )}
                    </DragOverlay>,
                    document.body
                )}
        </DndContext>
    );
}
