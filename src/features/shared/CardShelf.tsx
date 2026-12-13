import type { ReactNode } from 'react';
import { EmptyState, MediaCardSkeleton, Section, Shelf } from '@/ui';
import type { QueryResult } from './useQuery';

const SKELETONS = 6;

interface CardShelfProps<T> {
    title: ReactNode;
    query: QueryResult<readonly T[]>;
    render: (item: T) => ReactNode;
    round?: boolean;
    actions?: ReactNode;
    empty?: string;
    failed?: string;
}

export function CardShelf<T>({ title, query, render, round = false, actions, empty, failed }: CardShelfProps<T>) {
    if (query.data?.length) {
        return (
            <Shelf title={title} actions={actions}>
                {query.data.map(render)}
            </Shelf>
        );
    }
    if (!query.loading) {
        const message = query.error ? failed : query.data && empty;
        if (!message) return null;
        return (
            <Section title={title} actions={actions}>
                <EmptyState compact title={message} />
            </Section>
        );
    }
    return (
        <Shelf title={title} actions={actions}>
            {Array.from({ length: SKELETONS }, (_, index) => (
                <MediaCardSkeleton key={index} round={round} />
            ))}
        </Shelf>
    );
}
