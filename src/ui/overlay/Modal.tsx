import { Dialog } from '@base-ui/react/dialog';
import { useEffect, useRef, useState } from 'react';
import { DialogFrame, type DialogFrameProps } from './DialogFrame';
import { useLayer } from './useLayer';

interface ModalProps extends DialogFrameProps {
    open: boolean;
    onClose: () => void;
    dismissible?: boolean;
}

export function Modal({ open, onClose, dismissible = true, ...frame }: ModalProps) {
    const [entered, setEntered] = useState(false);
    const [closing, setClosing] = useState(false);
    const pendingClose = useRef(false);

    useEffect(() => {
        const id = requestAnimationFrame(() => setEntered(true));
        return () => cancelAnimationFrame(id);
    }, []);

    const visible = open && entered && !closing;

    const startClose = () => {
        if (!visible) return;
        pendingClose.current = true;
        setClosing(true);
    };

    const requestClose = () => {
        if (dismissible) startClose();
    };

    useLayer(visible, requestClose);

    return (
        <Dialog.Root
            open={visible}
            onOpenChange={(next) => {
                if (!next) requestClose();
            }}
            onOpenChangeComplete={(next) => {
                if (next || !pendingClose.current) return;
                pendingClose.current = false;
                setClosing(false);
                onClose();
            }}
            disablePointerDismissal={!dismissible}
        >
            <DialogFrame {...frame} onClose={startClose} />
        </Dialog.Root>
    );
}
