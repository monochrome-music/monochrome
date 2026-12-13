import { Field, Select } from '@/ui';

interface NumberSelectFieldProps {
    id: string;
    label: string;
    options: { value: string; label: string }[];
    value: number;
    onChange: (value: number) => void;
}

export function NumberSelectField({ id, label, options, value, onChange }: NumberSelectFieldProps) {
    return (
        <Field label={label} htmlFor={id}>
            <Select id={id} options={options} value={String(value)} onValueChange={(next) => onChange(Number(next))} />
        </Field>
    );
}
