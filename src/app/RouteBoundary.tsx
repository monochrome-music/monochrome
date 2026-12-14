import { captureException } from '@sentry/browser';
import { CircleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/ui/controls/Button';
import { EmptyState } from '@/ui/display/EmptyState';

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
        console.error(error, info.componentStack);
        captureException(error, { extra: { componentStack: info.componentStack } });
    }

    render() {
        const { error } = this.state;
        if (!error) return this.props.children;
        return <RouteError message={error.message} onRetry={() => this.setState({ error: null })} />;
    }
}
