import { CircleAlert, SearchX, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { NotFoundError } from '@/engine/api/errors';
import { Button, ButtonLink, EmptyState } from '@/ui';

interface NotFoundProps {
    what: string;
    description?: ReactNode;
    action?: ReactNode;
}

export function NotFound({ what, description, action }: NotFoundProps) {
    return (
        <EmptyState
            icon={<SearchX />}
            title={`${what} not found`}
            description={description ?? `This ${what.toLowerCase()} doesn't exist or is no longer available.`}
            action={action ?? <ButtonLink href="/">Go home</ButtonLink>}
        />
    );
}

interface LoadErrorProps {
    error: Error;
    what: string;
    onRetry: () => void;
}

export function LoadError({ error, what, onRetry }: LoadErrorProps) {
    if (error instanceof NotFoundError) return <NotFound what={what} />;
    return (
        <EmptyState
            icon={<CircleAlert />}
            title={`Couldn't load this ${what.toLowerCase()}`}
            description={error.message}
            action={<Button onClick={onRetry}>Try again</Button>}
        />
    );
}

export function SectionError({ error, title, onRetry }: { error: Error; title?: string; onRetry: () => void }) {
    return (
        <EmptyState
            compact
            icon={<CircleAlert />}
            title={title ?? 'Something went wrong'}
            description={error.message}
            action={
                <Button size="sm" onClick={onRetry}>
                    Try again
                </Button>
            }
        />
    );
}

export function Unavailable({ description }: { description: ReactNode }) {
    return (
        <EmptyState
            icon={<ShieldAlert />}
            title="Unavailable"
            description={description}
            action={<ButtonLink href="/">Go home</ButtonLink>}
        />
    );
}

export function NoMatches({ description }: { description?: ReactNode }) {
    return <EmptyState compact icon={<SearchX />} title="No matches" description={description} />;
}
