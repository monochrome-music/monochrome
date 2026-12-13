import { ExternalLink } from 'lucide-react';
import { useState } from 'react';
import { ButtonLink, Tabs } from '@/ui';
import styles from './Card.module.css';
import { AppleSteps, RazerSteps } from './CardSteps';
import { CopyRow } from './CopyRow';
import { ReminderPrompt } from './ReminderPrompt';

type CardKind = 'razer' | 'apple';

const CARDS: { value: CardKind; label: string }[] = [
    { value: 'razer', label: 'Razer' },
    { value: 'apple', label: 'Apple' },
];

const SUBMIT_URL = 'https://cryptpad.disroot.org/form/#/2/form/view/n9jhTU0PlDwn9cK9Gz64YOmoTtdSoOMqM85BECSPOp8';

export function CardPanel() {
    const [kind, setKind] = useState<CardKind>('razer');
    return (
        <>
            <p className={styles.intro}>
                Pay with a credit or debit card by buying a gift card and sending us the code. Razer and Apple cards
                have the lowest fees; other mainstream gift cards also work.
            </p>
            <Tabs items={CARDS} value={kind} onChange={setKind} label="Gift card type" variant="pill" />
            <div role="tabpanel">{kind === 'razer' ? <RazerSteps /> : <AppleSteps />}</div>
            <div className={styles.send}>
                <ButtonLink
                    href={SUBMIT_URL}
                    external
                    variant="primary"
                    size="lg"
                    fullWidth
                    icon={<ExternalLink aria-hidden="true" />}
                >
                    Submit gift card
                </ButtonLink>
                <CopyRow label="Or email" name="Email" value="waves@disroot.org" variant="inline" />
                <p className={styles.hint}>Include your Discord username to be credited and get the Donor role.</p>
            </div>
            <ReminderPrompt method="card" text="Sent a gift card? We can remind you next month." />
        </>
    );
}
