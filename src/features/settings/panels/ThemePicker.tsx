import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Download, Save, Search, Trash2, UploadCloud } from 'lucide-react';
import type { MessageKey } from '@/i18n/keys';
import { THEMES } from '@/engine/storage/settings-schema';
import {
    CARD_SIZES,
    COLOR_KEYS,
    COVER_SHAPES,
    PLAYER_STYLES,
    RANGES,
    SIDEBAR_SIDES,
    TEXT_CASES,
    THEME_PRESETS,
    cleanFont,
    encodeTheme,
    validateTheme,
    type ColorKey,
    type ThemeSpec,
} from '@/engine/theme/model';
import { THEME_LABELS, useActiveThemeSpec } from '@/features/theme/theme';
import {
    countInstall,
    deleteCommunityTheme,
    listCommunityThemes,
    publishTheme,
    type CommunitySort,
} from '@/engine/theme/community';
import { useQuery } from '@/features/shared';
import { useAuth } from '@/stores/auth';
import { useSettingState } from '@/stores/settings';
import { Button, ButtonLink, IconButton, Input, Select, Slider, Switch, confirm, toast } from '@/ui';
import styles from './ThemePicker.module.css';

const P = 'settings.appearance.theme.studio';
const key = (suffix: string) => `${P}.${suffix}` as MessageKey;

const percent = (n: number) => `${Math.round(n * 100)}%`;
const SWITCHES = ['blur', 'glass', 'shadows', 'borders'] as const;

const sameTheme = (a: ThemeSpec, b: ThemeSpec) => encodeTheme(a) === encodeTheme(b);

function ThemeCard({
    spec,
    active,
    onApply,
    onDelete,
    deleteLabel,
    author,
    installs,
}: {
    spec: ThemeSpec;
    active: boolean;
    onApply: () => void;
    onDelete?: () => void;
    deleteLabel?: string;
    author?: string;
    installs?: number;
}) {
    const { t } = useTranslation();
    return (
        <div className={styles.card} data-active={active || undefined}>
            <button type="button" className={styles.cardMain} onClick={onApply} aria-pressed={active}>
                <span className={styles.cardText}>
                    <span className={styles.cardName}>{spec.name}</span>
                    {(author ?? spec.author) && <span className={styles.cardAuthor}>{author ?? spec.author}</span>}
                </span>
                {installs !== undefined && (
                    <span className={styles.installs} title={t(key('installs'), { count: installs })}>
                        <Download size={12} /> {installs}
                    </span>
                )}
                {active && <Check size={16} />}
            </button>
            {onDelete && (
                <IconButton
                    size="sm"
                    label={deleteLabel ?? t(key('delete'))}
                    onClick={onDelete}
                    icon={<Trash2 size={14} />}
                />
            )}
        </div>
    );
}

function Choice<T extends string>({
    field,
    value,
    options,
    onChange,
}: {
    field: string;
    value: T;
    options: readonly T[];
    onChange: (value: T) => void;
}) {
    const { t } = useTranslation();
    return (
        <label className={styles.field}>
            <span>{t(key(field))}</span>
            <Select
                value={value}
                onValueChange={(next) => onChange(next as T)}
                options={options.map((option) => ({ value: option, label: t(key(`options.${option}`)) }))}
            />
        </label>
    );
}

function Range({
    field,
    value,
    range,
    onChange,
}: {
    field: string;
    value: number;
    range: { min: number; max: number; step: number };
    onChange: (value: number) => void;
}) {
    const { t } = useTranslation();
    return (
        <label className={styles.field}>
            <span>
                {t(key(field))} <span className={styles.value}>{percent(value)}</span>
            </span>
            <Slider
                label={t(key(field))}
                value={value}
                min={range.min}
                max={range.max}
                step={range.step}
                onChange={onChange}
                formatValue={percent}
            />
        </label>
    );
}

function FontField({ field, value, onChange }: { field: string; value: string; onChange: (v: string) => void }) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState(value);
    return (
        <label className={styles.field}>
            <span>{t(key(field))}</span>
            <Input
                value={draft}
                placeholder={t(key('fontPlaceholder'))}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => {
                    const clean = cleanFont(draft);
                    setDraft(clean);
                    if (clean !== value) onChange(clean);
                }}
            />
        </label>
    );
}

function Editor({ spec, onChange }: { spec: ThemeSpec; onChange: (spec: ThemeSpec) => void }) {
    const { t } = useTranslation();
    const update = (patch: Partial<ThemeSpec>) => onChange(validateTheme({ ...spec, ...patch }));
    const color = (name: ColorKey, value: string) => update({ colors: { ...spec.colors, [name]: value } });
    return (
        <div className={styles.editor}>
            <div className={styles.row}>
                <label className={styles.field}>
                    <span>{t(key('name'))}</span>
                    <Input value={spec.name} maxLength={40} onChange={(e) => update({ name: e.target.value })} />
                </label>
                <label className={styles.field}>
                    <span>{t(key('author'))}</span>
                    <Input value={spec.author} maxLength={40} onChange={(e) => update({ author: e.target.value })} />
                </label>
                <Choice
                    field="scheme"
                    value={spec.scheme}
                    options={['dark', 'light'] as const}
                    onChange={(scheme) => update({ scheme })}
                />
            </div>

            <h4 className={styles.heading}>{t(key('colors'))}</h4>
            <div className={styles.colors}>
                {COLOR_KEYS.map((name) => (
                    <label key={name} className={styles.color}>
                        <input type="color" value={spec.colors[name]} onChange={(e) => color(name, e.target.value)} />
                        <span>{t(key(`color.${name}`))}</span>
                    </label>
                ))}
            </div>

            <h4 className={styles.heading}>{t(key('typography'))}</h4>
            <div className={styles.row}>
                <FontField
                    key={`b${spec.fonts.body}`}
                    field="bodyFont"
                    value={spec.fonts.body}
                    onChange={(body) => update({ fonts: { ...spec.fonts, body } })}
                />
                <FontField
                    key={`d${spec.fonts.display}`}
                    field="displayFont"
                    value={spec.fonts.display}
                    onChange={(display) => update({ fonts: { ...spec.fonts, display } })}
                />
                <Choice
                    field="headings"
                    value={spec.layout.headings}
                    options={TEXT_CASES}
                    onChange={(headings) => update({ layout: { ...spec.layout, headings } })}
                />
            </div>
            <p className={styles.hint}>{t(key('fontHint'))}</p>
            <div className={styles.row}>
                <Range
                    field="textScale"
                    value={spec.scale.text}
                    range={RANGES.text}
                    onChange={(text) => update({ scale: { ...spec.scale, text } })}
                />
                <Range
                    field="weight"
                    value={spec.scale.weight}
                    range={RANGES.weight}
                    onChange={(weight) => update({ scale: { ...spec.scale, weight } })}
                />
            </div>

            <h4 className={styles.heading}>{t(key('layout'))}</h4>
            <div className={styles.row}>
                <Choice
                    field="sidebar"
                    value={spec.layout.sidebar}
                    options={SIDEBAR_SIDES}
                    onChange={(sidebar) => update({ layout: { ...spec.layout, sidebar } })}
                />
                <Choice
                    field="player"
                    value={spec.layout.player}
                    options={PLAYER_STYLES}
                    onChange={(player) => update({ layout: { ...spec.layout, player } })}
                />
                <Choice
                    field="cards"
                    value={spec.layout.cards}
                    options={CARD_SIZES}
                    onChange={(cards) => update({ layout: { ...spec.layout, cards } })}
                />
                <Choice
                    field="covers"
                    value={spec.layout.covers}
                    options={COVER_SHAPES}
                    onChange={(covers) => update({ layout: { ...spec.layout, covers } })}
                />
            </div>
            <div className={styles.row}>
                <Range
                    field="radius"
                    value={spec.scale.radius}
                    range={RANGES.radius}
                    onChange={(radius) => update({ scale: { ...spec.scale, radius } })}
                />
                <Range
                    field="density"
                    value={spec.scale.density}
                    range={RANGES.density}
                    onChange={(density) => update({ scale: { ...spec.scale, density } })}
                />
            </div>

            <h4 className={styles.heading}>{t(key('effects'))}</h4>
            <div className={styles.row}>
                {SWITCHES.map((name) => (
                    <label key={name} className={styles.toggle}>
                        <span>{t(key(name))}</span>
                        <Switch
                            label={t(key(name))}
                            checked={spec.effects[name]}
                            onCheckedChange={(on) => update({ effects: { ...spec.effects, [name]: on } })}
                        />
                    </label>
                ))}
                <Range
                    field="glow"
                    value={spec.effects.glow}
                    range={RANGES.glow}
                    onChange={(glow) => update({ effects: { ...spec.effects, glow } })}
                />
            </div>
        </div>
    );
}

function Community({
    active,
    version,
    onApply,
}: {
    active: ThemeSpec | null;
    version: number;
    onApply: (spec: ThemeSpec) => void;
}) {
    const { t } = useTranslation();
    const [draft, setDraft] = useState('');
    const [q, setQ] = useState('');
    const [sort, setSort] = useState<CommunitySort>('popular');
    const [pages, setPages] = useState(1);
    const { data, loading, error, reload } = useQuery(
        `community-themes:${sort}:${q}:${pages}:${version}`,
        async (signal) => {
            const items = [];
            let more = false;
            for (let page = 1; page <= pages; page++) {
                const result = await listCommunityThemes({ q, sort, page }, signal);
                items.push(...result.items);
                more = result.more;
            }
            return { items, more };
        }
    );
    return (
        <>
            <h4 className={styles.heading}>{t(key('community'))}</h4>
            <form
                className={styles.searchRow}
                onSubmit={(event) => {
                    event.preventDefault();
                    setPages(1);
                    setQ(draft.trim());
                }}
            >
                <Input
                    value={draft}
                    placeholder={t(key('searchThemes'))}
                    onChange={(event) => setDraft(event.target.value)}
                    aria-label={t(key('searchThemes'))}
                />
                <IconButton size="sm" type="submit" label={t(key('searchThemes'))} icon={<Search size={14} />} />
                <Select
                    value={sort}
                    onValueChange={(next) => {
                        setPages(1);
                        setSort(next as CommunitySort);
                    }}
                    options={[
                        { value: 'popular', label: t(key('popular')) },
                        { value: 'new', label: t(key('newest')) },
                    ]}
                />
            </form>
            {error && !data ? (
                <div className={styles.actions}>
                    <span className={styles.hint}>{t(key('loadFailed'))}</span>
                    <Button size="sm" onClick={reload}>
                        {t('common.actions.retry')}
                    </Button>
                </div>
            ) : data && data.items.length === 0 && !loading ? (
                <p className={styles.hint}>{t(key('noThemes'))}</p>
            ) : (
                <div className={styles.cards}>
                    {data?.items.map((item) => (
                        <ThemeCard
                            key={item.id}
                            spec={item.spec}
                            author={item.author}
                            installs={item.installs}
                            active={active !== null && sameTheme(item.spec, active)}
                            onApply={() => {
                                countInstall(item.id);
                                onApply(item.spec);
                            }}
                        />
                    ))}
                </div>
            )}
            {data?.more && (
                <div className={styles.actions}>
                    <Button size="sm" disabled={loading} onClick={() => setPages(pages + 1)}>
                        {t(key('more'))}
                    </Button>
                </div>
            )}
        </>
    );
}

function Published({
    version,
    active,
    onApply,
    onChange,
}: {
    version: number;
    active: ThemeSpec | null;
    onApply: (spec: ThemeSpec) => void;
    onChange: () => void;
}) {
    const { t } = useTranslation();
    const { data, reload } = useQuery(`community-themes:mine:${version}`, (signal) =>
        listCommunityThemes({ mine: true, sort: 'new' }, signal)
    );
    if (!data?.items.length) return null;
    const remove = async (id: string, name: string) => {
        const ok = await confirm({
            title: t(key('unpublishTitle'), { name }),
            confirmLabel: t(key('unpublish')),
            danger: true,
        });
        if (!ok) return;
        try {
            await deleteCommunityTheme(id);
            reload();
            onChange();
        } catch {
            toast.error(t(key('unpublishFailed')));
        }
    };
    return (
        <>
            <h4 className={styles.heading}>{t(key('published'))}</h4>
            <div className={styles.cards}>
                {data.items.map((item) => (
                    <ThemeCard
                        key={item.id}
                        spec={item.spec}
                        installs={item.installs}
                        active={active !== null && sameTheme(item.spec, active)}
                        onApply={() => onApply(item.spec)}
                        onDelete={() => void remove(item.id, item.name)}
                        deleteLabel={t(key('unpublish'))}
                    />
                ))}
            </div>
        </>
    );
}

export function ThemePicker() {
    const { t } = useTranslation();
    const [active, setTheme] = useSettingState('theme');
    const [, setSpec] = useSettingState('themeSpec');
    const [saved, setSaved] = useSettingState('savedThemes');
    const spec = useActiveThemeSpec();
    const custom = active === 'custom';
    const signedIn = useAuth((state) => state.user !== null);
    const [publishing, setPublishing] = useState(false);
    const [version, setVersion] = useState(0);

    const apply = (next: ThemeSpec) => {
        setSpec(validateTheme(next));
        setTheme('custom');
    };
    const save = (next: ThemeSpec) => {
        const list = saved.filter((item) => item.name !== next.name);
        setSaved([validateTheme(next), ...list].slice(0, 50));
    };
    const publish = async () => {
        setPublishing(true);
        try {
            await publishTheme(spec);
            toast.success(t(key('publishedToast'), { name: spec.name }));
            setVersion((v) => v + 1);
        } catch (error) {
            toast.error(error instanceof Error && error.message ? error.message : t(key('publishFailed')));
        } finally {
            setPublishing(false);
        }
    };

    return (
        <div className={styles.block}>
            <div className={styles.grid} role="radiogroup" aria-label={t('settings.appearance.theme.label')}>
                {THEMES.map((theme) => (
                    <button
                        key={theme}
                        type="button"
                        role="radio"
                        aria-checked={active === theme}
                        className={styles.option}
                        onClick={() => setTheme(theme)}
                    >
                        {t(THEME_LABELS[theme])}
                    </button>
                ))}
            </div>

            <h4 className={styles.heading}>{t(key('gallery'))}</h4>
            <div className={styles.cards}>
                {THEME_PRESETS.map((preset) => (
                    <ThemeCard
                        key={preset.name}
                        spec={preset}
                        active={custom && sameTheme(preset, spec)}
                        onApply={() => apply(preset)}
                    />
                ))}
            </div>

            {saved.length > 0 && (
                <>
                    <h4 className={styles.heading}>{t(key('mine'))}</h4>
                    <div className={styles.cards}>
                        {saved.map((item) => (
                            <ThemeCard
                                key={item.name}
                                spec={validateTheme(item)}
                                active={custom && sameTheme(validateTheme(item), spec)}
                                onApply={() => apply(item)}
                                onDelete={() => setSaved(saved.filter((other) => other !== item))}
                            />
                        ))}
                    </div>
                </>
            )}

            {custom && (
                <>
                    <Editor spec={spec} onChange={setSpec} />
                    <div className={styles.actions}>
                        <Button size="sm" variant="primary" onClick={() => save(spec)} icon={<Save size={14} />}>
                            {t(key('save'))}
                        </Button>
                        {signedIn ? (
                            <Button
                                size="sm"
                                disabled={publishing}
                                onClick={() => void publish()}
                                icon={<UploadCloud size={14} />}
                            >
                                {t(key('publish'))}
                            </Button>
                        ) : (
                            <ButtonLink size="sm" href="/account" icon={<UploadCloud size={14} />}>
                                {t(key('signInToPublish'))}
                            </ButtonLink>
                        )}
                        <Button size="sm" onClick={() => setSpec(null)}>
                            {t('common.actions.reset')}
                        </Button>
                    </div>
                </>
            )}

            <Community
                active={custom ? spec : null}
                version={version}
                onApply={(next) => {
                    save(next);
                    apply(next);
                }}
            />
            {signedIn && (
                <Published
                    version={version}
                    active={custom ? spec : null}
                    onApply={apply}
                    onChange={() => setVersion((v) => v + 1)}
                />
            )}
        </div>
    );
}
