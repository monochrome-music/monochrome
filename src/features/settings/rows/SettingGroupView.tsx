import type { SettingGroup } from '../types';
import { SettingItemView } from './SettingItemView';
import styles from './Rows.module.css';

export function SettingGroupView({ group }: { group: SettingGroup }) {
    return (
        <section className={styles.group} aria-label={group.title}>
            <h3 className={styles.groupTitle}>{group.title}</h3>
            <div className={styles.list}>
                {group.items.map((item) => (
                    <SettingItemView key={item.label} item={item} />
                ))}
            </div>
        </section>
    );
}
