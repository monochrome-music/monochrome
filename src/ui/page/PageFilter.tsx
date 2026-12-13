import { SearchInput, type SearchInputProps } from '../controls/SearchInput';
import styles from './PageFilter.module.css';

type PageFilterProps = Omit<SearchInputProps, 'wrapperClassName' | 'aria-label'> & { label: string };

export function PageFilter({ label, placeholder = `${label}...`, ...props }: PageFilterProps) {
    return <SearchInput {...props} placeholder={placeholder} aria-label={label} wrapperClassName={styles.filter} />;
}
