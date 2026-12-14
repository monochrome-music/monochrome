import { labelId, useLabel } from '../label';
import type { SettingGroup } from '../types';
import { SettingItemView } from './SettingItemView';
import styles from './Rows.module.css';

export function SettingGroupView({ group }: { group: SettingGroup }) {
    const translate = useLabel();
    const title = translate(group.title);
    return (
        <section className={styles.group} aria-label={title}>
            <h3 className={styles.groupTitle}>{title}</h3>
            <div className={styles.list}>
                {group.items.map((item) => (
                    <SettingItemView key={labelId(item.label)} item={item} />
                ))}
            </div>
        </section>
    );
}
