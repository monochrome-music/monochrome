import { useState, type ComponentProps } from 'react';
import { Input } from '@/ui';

interface NumberInputProps extends Omit<ComponentProps<typeof Input>, 'type' | 'value' | 'onChange' | 'onBlur'> {
    value: number;
    onValue: (value: number) => void;
}

export function NumberInput({ value, onValue, ...rest }: NumberInputProps) {
    const [draft, setDraft] = useState<string | null>(null);
    return (
        <Input
            {...rest}
            type="number"
            value={draft ?? value}
            onChange={(event) => {
                setDraft(event.target.value);
                const next = event.target.valueAsNumber;
                if (Number.isFinite(next)) onValue(next);
            }}
            onBlur={() => setDraft(null)}
        />
    );
}
