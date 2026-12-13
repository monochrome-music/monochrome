import { useState, type FormEvent } from 'react';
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
    const signedIn = useAuth((state) => state.user !== null);
    const [nickname, setNickname] = useState(prompt.kind === 'nickname' ? prompt.suggested : '');

    if (prompt.kind === 'confirm') {
        return (
            <Modal
                open
                onClose={onCancel}
                size="sm"
                title="Join Party"
                description="You are about to join a listening party. Everyone in the party will see your profile. Are you ready to listen together?"
                footer={
                    <>
                        <Button variant="ghost" onClick={onCancel}>
                            Cancel
                        </Button>
                        <Button variant="primary" onClick={() => onJoin()}>
                            Join Party
                        </Button>
                    </>
                }
            />
        );
    }

    const submit = (event: FormEvent) => {
        event.preventDefault();
        onJoin(nickname.trim() || 'Guest');
    };

    return (
        <Modal
            open
            onClose={onCancel}
            size="sm"
            title={signedIn ? 'Pick a Nickname' : 'Join as Guest'}
            description={
                signedIn
                    ? "You don't have a profile yet. Pick a nickname so other people in the party can see who you are."
                    : 'Enter a nickname to join the party!'
            }
        >
            <form className={styles.nicknameForm} onSubmit={submit}>
                <Input
                    value={nickname}
                    onChange={(event) => setNickname(event.target.value)}
                    placeholder="Your nickname"
                    aria-label="Your nickname"
                    maxLength={40}
                    data-autofocus
                />
                <div className={styles.nicknameActions}>
                    <Button variant="ghost" onClick={onCancel}>
                        Cancel
                    </Button>
                    <Button type="submit" variant="primary">
                        Join Party
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
