import { X } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { searchMembers } from '@/engine/donations/api';
import type { DiscordMember } from '@/engine/donations/types';
import { errorMessage } from '@/lib/error';
import { Avatar, Field, IconButton, Input, Spinner } from '@/ui';
import styles from './Donate.module.css';

const DEBOUNCE_MS = 250;
const MIN_QUERY = 2;

interface Results {
    query: string;
    members: DiscordMember[];
    error?: string;
}

function MemberText({ member }: { member: DiscordMember }) {
    return (
        <>
            <Avatar src={member.avatar} name={member.displayName} size="sm" />
            <span className={styles.memberText}>
                <span className={styles.memberName}>{member.displayName}</span>
                <span className={styles.memberHandle}>{member.username}</span>
            </span>
        </>
    );
}

interface MemberPickerProps {
    member: DiscordMember | null;
    onChange: (member: DiscordMember | null) => void;
}

export function MemberPicker({ member, onChange }: MemberPickerProps) {
    const { t } = useTranslation();
    const id = useId();
    const [text, setText] = useState('');
    const [results, setResults] = useState<Results | null>(null);
    const query = text.trim();

    useEffect(() => {
        if (query.length < MIN_QUERY) return;
        const abort = new AbortController();
        const timer = setTimeout(() => {
            searchMembers(query, abort.signal).then(
                (members) => setResults({ query, members }),
                (error: unknown) => {
                    if (!abort.signal.aborted) setResults({ query, members: [], error: errorMessage(error) });
                }
            );
        }, DEBOUNCE_MS);
        return () => {
            clearTimeout(timer);
            abort.abort();
        };
    }, [query]);

    if (member)
        return (
            <div className={styles.member}>
                <MemberText member={member} />
                <IconButton
                    size="sm"
                    label={t('account.donate.extras.remove')}
                    icon={<X />}
                    onClick={() => onChange(null)}
                />
            </div>
        );

    const searching = query.length >= MIN_QUERY;
    const current = searching && results?.query === query ? results : null;
    const pick = (next: DiscordMember) => {
        setText('');
        onChange(next);
    };
    return (
        <Field label={t('account.donate.extras.discord')} htmlFor={id} hint={t('account.donate.extras.discordHint')}>
            <Input
                id={id}
                placeholder={t('account.donate.extras.search')}
                autoComplete="off"
                spellCheck={false}
                maxLength={32}
                value={text}
                end={searching && !current ? <Spinner size="sm" label="" /> : undefined}
                onChange={(event) => setText(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    const first = current?.members[0];
                    if (first) pick(first);
                }}
            />
            {current && (
                <div className={styles.members} aria-live="polite">
                    {current.members.map((entry) => (
                        <button key={entry.id} type="button" className={styles.member} onClick={() => pick(entry)}>
                            <MemberText member={entry} />
                        </button>
                    ))}
                    {current.members.length === 0 && (
                        <p className={styles.hint}>{current.error ?? t('account.donate.extras.nobody')}</p>
                    )}
                </div>
            )}
        </Field>
    );
}
