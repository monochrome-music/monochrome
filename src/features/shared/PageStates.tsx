import { CircleAlert, SearchX, ShieldAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { NotFoundError } from '@/engine/api/errors';
import { Button, ButtonLink, EmptyState } from '@/ui';

interface NotFoundProps {
    what: string;
    description?: ReactNode;
    action?: ReactNode;
}

export function NotFound({ what, description, action }: NotFoundProps) {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<SearchX />}
            title={t('shared.pageStates.notFound', { what })}
            description={
                description ?? t('shared.pageStates.notFoundDescription', { what, whatLower: what.toLowerCase() })
            }
            action={action ?? <ButtonLink href="/">{t('shared.pageStates.goHome')}</ButtonLink>}
        />
    );
}

interface LoadErrorProps {
    error: Error;
    what: string;
    onRetry: () => void;
}

export function LoadError({ error, what, onRetry }: LoadErrorProps) {
    const { t } = useTranslation();
    if (error instanceof NotFoundError) return <NotFound what={what} />;
    return (
        <EmptyState
            icon={<CircleAlert />}
            title={t('shared.pageStates.loadFailed', { what, whatLower: what.toLowerCase() })}
            description={error.message}
            action={<Button onClick={onRetry}>{t('shared.pageStates.tryAgain')}</Button>}
        />
    );
}

export function SectionError({ error, title, onRetry }: { error: Error; title?: string; onRetry: () => void }) {
    const { t } = useTranslation();
    return (
        <EmptyState
            compact
            icon={<CircleAlert />}
            title={title ?? t('common.state.error')}
            description={error.message}
            action={
                <Button size="sm" onClick={onRetry}>
                    {t('shared.pageStates.tryAgain')}
                </Button>
            }
        />
    );
}

export function Unavailable({ description }: { description: ReactNode }) {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<ShieldAlert />}
            title={t('shared.pageStates.unavailable')}
            description={description}
            action={<ButtonLink href="/">{t('shared.pageStates.goHome')}</ButtonLink>}
        />
    );
}

export function NoMatches({ description }: { description?: ReactNode }) {
    const { t } = useTranslation();
    return <EmptyState compact icon={<SearchX />} title={t('shared.pageStates.noMatches')} description={description} />;
}
