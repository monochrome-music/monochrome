import { useTranslation } from 'react-i18next';
import { SearchInput, type SearchInputProps } from '../controls/SearchInput';
import styles from './PageFilter.module.css';

type PageFilterProps = Omit<SearchInputProps, 'wrapperClassName' | 'aria-label'> & { label: string };

export function PageFilter({ label, placeholder, ...props }: PageFilterProps) {
    const { t } = useTranslation();
    return (
        <SearchInput
            {...props}
            placeholder={placeholder ?? t('shell.ui.filter.placeholder', { label })}
            aria-label={label}
            wrapperClassName={styles.filter}
        />
    );
}
