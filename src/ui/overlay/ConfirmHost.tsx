import { useSyncExternalStore } from 'react';
import { ConfirmDialog } from './ConfirmDialog';
import { confirmStore } from './confirmStore';

export function ConfirmHost() {
    const { request, open } = useSyncExternalStore(confirmStore.subscribe, confirmStore.getSnapshot);
    if (!request) return null;
    return (
        <ConfirmDialog
            open={open}
            title={request.title}
            description={request.description}
            confirmLabel={request.confirmLabel}
            cancelLabel={request.cancelLabel}
            danger={request.danger}
            onClose={() => confirmStore.settle(false)}
            onConfirm={() => confirmStore.settle(true)}
        />
    );
}
