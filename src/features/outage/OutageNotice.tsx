import { useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { readString, writeString } from '@/engine/storage/local';
import { Button, Modal } from '@/ui';

const SEEN_KEY = 'monochrome-outage-notice';

export function OutageNotice() {
    const { t } = useTranslation();
    const [open, setOpen] = useState(() => readString(SEEN_KEY) === null);
    if (!open) return null;

    const close = () => {
        writeString(SEEN_KEY, '1');
        setOpen(false);
    };

    return (
        <Modal
            open
            onClose={close}
            size="sm"
            title={t('shell.outage.title')}
            footer={
                <Button variant="primary" data-autofocus onClick={close}>
                    {t('shell.outage.ok')}
                </Button>
            }
        >
            <p>
                <Trans
                    i18nKey="shell.outage.text"
                    components={{
                        a: (
                            <a
                                href="https://spectrima.org"
                                target="_blank"
                                rel="noopener"
                                style={{ textDecoration: 'underline' }}
                            />
                        ),
                    }}
                />
            </p>
        </Modal>
    );
}
