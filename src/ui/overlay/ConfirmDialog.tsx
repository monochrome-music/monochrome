import { AlertDialog } from '@base-ui/react/alert-dialog';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '../controls/Button';
import { DialogFrame } from './DialogFrame';
import { useLayer } from './useLayer';

interface ConfirmDialogProps {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: ReactNode;
    description?: ReactNode;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    loading?: boolean;
}

export function ConfirmDialog({
    open,
    onClose,
    onConfirm,
    title,
    description,
    confirmLabel,
    cancelLabel,
    danger = false,
    loading = false,
}: ConfirmDialogProps) {
    const { t } = useTranslation();
    const requestClose = () => {
        if (!loading) onClose();
    };

    useLayer(open, requestClose);

    return (
        <AlertDialog.Root
            open={open}
            onOpenChange={(next) => {
                if (!next) requestClose();
            }}
        >
            <DialogFrame
                title={title}
                description={description}
                size="sm"
                hideClose
                onClose={onClose}
                footer={
                    <>
                        <Button variant="ghost" onClick={onClose} disabled={loading}>
                            {cancelLabel ?? t('common.actions.cancel')}
                        </Button>
                        <Button
                            variant={danger ? 'danger' : 'primary'}
                            onClick={onConfirm}
                            loading={loading}
                            data-autofocus
                        >
                            {confirmLabel ?? t('common.actions.confirm')}
                        </Button>
                    </>
                }
            />
        </AlertDialog.Root>
    );
}
