import { Search, X } from 'lucide-react';
import type { FormEvent, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton } from './IconButton';
import { Input, type InputProps } from './Input';

export interface SearchInputProps extends Omit<
    InputProps,
    'value' | 'onChange' | 'icon' | 'end' | 'type' | 'onSubmit'
> {
    value: string;
    onValueChange: (value: string) => void;
    onSubmit?: (value: string) => void;
    clearLabel?: string;
    ref?: Ref<HTMLInputElement>;
}

export function SearchInput({
    value,
    onValueChange,
    onSubmit,
    clearLabel,
    size = 'md',
    wrapperClassName,
    ...rest
}: SearchInputProps) {
    const { t } = useTranslation();
    const submit = (event: FormEvent) => {
        event.preventDefault();
        onSubmit?.(value);
    };

    return (
        <form role="search" onSubmit={submit} className={wrapperClassName}>
            <Input
                type="search"
                size={size}
                icon={<Search />}
                value={value}
                onChange={(event) => onValueChange(event.target.value)}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
                end={
                    value ? (
                        <IconButton
                            label={clearLabel ?? t('shell.ui.search.clear')}
                            icon={<X />}
                            size="sm"
                            onClick={() => onValueChange('')}
                        />
                    ) : undefined
                }
                {...rest}
            />
        </form>
    );
}
