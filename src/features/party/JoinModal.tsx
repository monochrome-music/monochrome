import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { JoinPrompt } from '@/engine/party/profile';
import { useAuth } from '@/stores/auth';
import { Button, Input, Modal } from '@/ui';
import styles from './Party.module.css';

interface JoinModalProps {
    prompt: Exclude<JoinPrompt, { kind: 'none' }>;
    onJoin: (nickname?: string) => void;
    onCancel: () => void;
}

export function JoinModal({ prompt, onJoin, onCancel }: JoinModalProps) {
    const { t } = useTranslation();
    const signedIn = useAuth((state) => state.user !== null);
    const [nickname, setNickname] = useState(prompt.kind === 'nickname' ? prompt.suggested : '');

    if (prompt.kind === 'confirm') {
        return (
            <Modal
                open
                onClose={onCancel}
                size="sm"
                title={t('party.join.title')}
                description={t('party.join.confirm')}
                footer={
                    <>
                        <Button variant="ghost" onClick={onCancel}>
                            {t('common.actions.cancel')}
                        </Button>
                        <Button variant="primary" onClick={() => onJoin()}>
                            {t('party.join.action')}
                        </Button>
                    </>
                }
            />
        );
    }

    const submit = (event: FormEvent) => {
        event.preventDefault();
        onJoin(nickname.trim() || t('party.guest'));
    };

    return (
        <Modal
            open
            onClose={onCancel}
            size="sm"
            title={signedIn ? t('party.join.pickNickname') : t('party.join.asGuest')}
            description={signedIn ? t('party.join.pickNicknameDescription') : t('party.join.guestDescription')}
        >
            <form className={styles.nicknameForm} onSubmit={submit}>
                <Input
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder={t('party.join.nicknamePlaceholder')}
                    aria-label={t('party.join.nicknamePlaceholder')}
                    maxLength={40}
                    data-autofocus
                />
                <div className={styles.nicknameActions}>
                    <Button variant="ghost" onClick={onCancel}>
                        {t('common.actions.cancel')}
                    </Button>
                    <Button type="submit" variant="primary">
                        {t('party.join.action')}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
