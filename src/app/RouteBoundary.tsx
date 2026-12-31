import { captureException } from '@sentry/browser';
import { CircleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/controls/Button';
import { EmptyState } from '@/ui/display/EmptyState';
import { isBusy } from '@/lib/busy';
import { usePlayer } from '@/stores/player';
import { claimAutoReload, isMissingFile, reloadForUpdate } from './staleBuild';

function RouteError({ message, onRetry }: { message: string; onRetry: () => void }) {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<CircleAlert />}
            title={t('shell.routeError.title')}
            description={message}
            action={<Button onClick={onRetry}>{t('shell.routeError.retry')}</Button>}
        />
    );
}

function UpdateNeeded() {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<CircleAlert />}
            title={t('shell.update.title')}
            description={t('shell.update.webDescription')}
            action={<Button onClick={() => void reloadForUpdate()}>{t('shell.update.action')}</Button>}
        />
    );
}

const isInUse = (): boolean => {
    const { status } = usePlayer.getState();
    return isBusy() || status === 'playing' || status === 'loading';
};

interface RouteBoundaryProps {
    resetKey: string;
    children: ReactNode;
}

interface RouteBoundaryState {
    error: Error | null;
    key: string;
}

export class RouteBoundary extends Component<RouteBoundaryProps, RouteBoundaryState> {
    state: RouteBoundaryState = { error: null, key: this.props.resetKey };

    static getDerivedStateFromError(error: unknown): Partial<RouteBoundaryState> {
        return { error: error instanceof Error ? error : new Error(String(error)) };
    }

    static getDerivedStateFromProps(
        props: RouteBoundaryProps,
        state: RouteBoundaryState
    ): Partial<RouteBoundaryState> | null {
        return props.resetKey === state.key ? null : { error: null, key: props.resetKey };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        if (isMissingFile(error) && !isInUse() && claimAutoReload()) {
            void reloadForUpdate();
            return;
        }
        console.error(error, info.componentStack);
        captureException(error, { extra: { componentStack: info.componentStack } });
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        if (isMissingFile(error)) return <UpdateNeeded />;
        return <RouteError message={error.message} onRetry={() => this.setState({ error: null })} />;
    }
}
