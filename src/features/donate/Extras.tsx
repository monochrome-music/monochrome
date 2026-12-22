import { Collapsible } from '@base-ui/react/collapsible';
import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Field, Input, Textarea } from '@/ui';
import type { Draft, PatchDraft } from './draft';
import styles from './Donate.module.css';
import { MemberPicker } from './MemberPicker';

export function Extras({ draft, patch }: { draft: Draft; patch: PatchDraft }) {
    const { t } = useTranslation();
    const id = useId();
    return (
        <Collapsible.Root defaultOpen={Boolean(draft.name || draft.message || draft.member)}>
            <Collapsible.Trigger className={styles.disclosure}>
                {t('account.donate.extras.title')}
                <ChevronDown aria-hidden="true" />
            </Collapsible.Trigger>
            <Collapsible.Panel className={styles.collapse}>
                <div className={styles.extras}>
                    <Field label={t('account.donate.extras.name')} htmlFor={`${id}-name`}>
                        <Input
                            id={`${id}-name`}
                            autoComplete="nickname"
                            maxLength={60}
                            value={draft.name}
                            onChange={(event) => patch({ name: event.target.value })}
                        />
                    </Field>
                    <Field label={t('account.donate.extras.message')} htmlFor={`${id}-message`}>
                        <Textarea
                            id={`${id}-message`}
                            rows={2}
                            maxLength={280}
                            value={draft.message}
                            onChange={(event) => patch({ message: event.target.value })}
                        />
                    </Field>
                    <MemberPicker member={draft.member} onChange={(member) => patch({ member })} />
                </div>
            </Collapsible.Panel>
        </Collapsible.Root>
    );
}
