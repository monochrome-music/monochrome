import { Plus, X } from 'lucide-react';
import { useEffect, useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { loadCandidates } from '@/engine/smartplaylists/refresh';
import {
    evaluate,
    FIELD_TYPES,
    isCompleteRule,
    SMART_FIELDS,
    SMART_SORTS,
    TYPE_OPS,
    type Candidate,
} from '@/engine/smartplaylists/rules';
import type { SmartField, SmartOp, SmartRule, SmartRules, SmartSort, UserPlaylist } from '@/engine/types';
import { uuid } from '@/lib/id';
import { useLibrary } from '@/stores/library';
import { Button, Field, IconButton, Input, Modal, Select, toast } from '@/ui';
import form from './FormModal.module.css';
import { closeSmartPlaylist, useModals } from './modals';
import { userPlaylistPath } from './paths';
import styles from './SmartPlaylistModal.module.css';

type Row = SmartRule & { key: string };

const DEFAULT_VALUES = { flag: 'true', text: '', number: '1', date: '30' };

const newRow = (field: SmartField): Row => {
    const type = FIELD_TYPES[field];
    return { key: uuid(), field, op: TYPE_OPS[type][0] ?? 'is', value: field === 'year' ? '' : DEFAULT_VALUES[type] };
};

interface RuleRowProps {
    rule: Row;
    onChange: (rule: Row) => void;
    onRemove: () => void;
}

function RuleRow({ rule, onChange, onRemove }: RuleRowProps) {
    const { t } = useTranslation();
    const type = FIELD_TYPES[rule.field];
    const setValue = (value: string) => onChange({ ...rule, value });
    return (
        <div className={styles.rule}>
            <Select
                aria-label={t('shared.smartPlaylist.field')}
                value={rule.field}
                options={SMART_FIELDS.map((value) => ({ value, label: t(`shared.smartPlaylist.fields.${value}`) }))}
                onValueChange={(field) => onChange({ ...newRow(field as SmartField), key: rule.key })}
            />
            <Select
                aria-label={t('shared.smartPlaylist.condition')}
                value={rule.op}
                options={TYPE_OPS[type].map((value) => ({ value, label: t(`shared.smartPlaylist.ops.${value}`) }))}
                onValueChange={(op) => onChange({ ...rule, op: op as SmartOp })}
            />
            <div className={styles.value}>
                {type === 'flag' ? (
                    <Select
                        aria-label={t('shared.smartPlaylist.value')}
                        value={rule.value}
                        options={[
                            { value: 'true', label: t('shared.smartPlaylist.yes') },
                            { value: 'false', label: t('shared.smartPlaylist.no') },
                        ]}
                        onValueChange={setValue}
                    />
                ) : (
                    <Input
                        aria-label={t(type === 'date' ? 'shared.smartPlaylist.days' : 'shared.smartPlaylist.value')}
                        placeholder={type === 'date' ? t('shared.smartPlaylist.days') : undefined}
                        type={type === 'text' ? 'text' : 'number'}
                        min={0}
                        step={1}
                        required
                        value={rule.value}
                        onChange={(event) => setValue(event.target.value)}
                    />
                )}
            </div>
            <IconButton
                label={t('shared.smartPlaylist.removeRule')}
                icon={<X />}
                variant="ghost"
                size="sm"
                onClick={onRemove}
            />
        </div>
    );
}

function SmartPlaylistForm({ playlist }: { playlist: UserPlaylist | null }) {
    const { t } = useTranslation();
    const [, navigate] = useLocation();
    const formId = useId();
    const nameId = useId();
    const limitId = useId();
    const initial = playlist?.smart;
    const [name, setName] = useState(playlist?.name ?? '');
    const [match, setMatch] = useState<SmartRules['match']>(initial?.match ?? 'all');
    const [rows, setRows] = useState<Row[]>(
        () => initial?.rules.map((rule) => ({ ...rule, key: uuid() })) ?? [newRow('liked')]
    );
    const [sort, setSort] = useState<SmartSort>(initial?.sort ?? 'recentlyLiked');
    const [limit, setLimit] = useState(initial?.limit ? String(initial.limit) : '');
    const [candidates, setCandidates] = useState<Candidate[] | null>(null);
    const [now] = useState(() => Date.now());
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let live = true;
        void loadCandidates().then((list) => {
            if (live) setCandidates(list);
        });
        return () => {
            live = false;
        };
    }, []);

    const smart: SmartRules = {
        match,
        rules: rows.map(({ field, op, value }) => ({ field, op, value: value.trim() })),
        sort,
        limit: Math.floor(Number(limit)) > 0 ? Math.floor(Number(limit)) : null,
    };
    const complete = rows.every(isCompleteRule);
    const count = candidates && complete ? evaluate(smart, candidates, now).length : null;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (!name.trim() || !complete) return;
        setSaving(true);
        try {
            const tracks = evaluate(smart, await loadCandidates(), now);
            const library = useLibrary.getState();
            if (playlist) {
                await library.updatePlaylist(playlist.id, { name: name.trim(), smart, tracks });
                toast.success(t('shared.playlistForm.updated'));
            } else {
                const created = await library.createPlaylist(name.trim(), tracks, { smart });
                toast.success(t('shared.playlistForm.created', { name: created.name }));
                navigate(userPlaylistPath(created.id));
            }
            closeSmartPlaylist();
        } catch (error) {
            setSaving(false);
            toast.error(t('shared.playlistForm.saveFailed'), {
                description: error instanceof Error ? error.message : undefined,
            });
        }
    };

    return (
        <Modal
            open
            onClose={closeSmartPlaylist}
            title={t(playlist ? 'shared.smartPlaylist.editTitle' : 'shared.smartPlaylist.createTitle')}
            description={t('shared.smartPlaylist.description')}
            footer={
                <>
                    <Button variant="ghost" onClick={closeSmartPlaylist}>
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form={formId}
                        loading={saving}
                        disabled={!name.trim() || !complete}
                    >
                        {t(playlist ? 'common.actions.save' : 'common.actions.create')}
                    </Button>
                </>
            }
        >
            <form id={formId} className={form.form} onSubmit={submit}>
                <Input
                    id={nameId}
                    aria-label={t('shared.form.name')}
                    placeholder={t('shared.playlistForm.namePlaceholder')}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    data-autofocus
                    required
                />
                <div className={styles.rules}>
                    {rows.length > 1 && (
                        <Select
                            aria-label={t('shared.smartPlaylist.match')}
                            value={match}
                            options={[
                                { value: 'all', label: t('shared.smartPlaylist.matchAll') },
                                { value: 'any', label: t('shared.smartPlaylist.matchAny') },
                            ]}
                            onValueChange={(value) => setMatch(value === 'any' ? 'any' : 'all')}
                        />
                    )}
                    {rows.map((row) => (
                        <RuleRow
                            key={row.key}
                            rule={row}
                            onChange={(next) => setRows(rows.map((item) => (item.key === row.key ? next : item)))}
                            onRemove={() => setRows(rows.filter((item) => item.key !== row.key))}
                        />
                    ))}
                    <Button
                        className={styles.add}
                        size="sm"
                        variant="ghost"
                        icon={<Plus />}
                        onClick={() => setRows([...rows, newRow('artist')])}
                    >
                        {t('shared.smartPlaylist.addRule')}
                    </Button>
                </div>
                <div className={styles.row}>
                    <Field label={t('shared.smartPlaylist.sort')}>
                        <Select
                            aria-label={t('shared.smartPlaylist.sort')}
                            value={sort}
                            options={SMART_SORTS.map((value) => ({
                                value,
                                label: t(`shared.smartPlaylist.sorts.${value}`),
                            }))}
                            onValueChange={(value) => setSort(value as SmartSort)}
                        />
                    </Field>
                    <Field label={t('shared.smartPlaylist.limit')} htmlFor={limitId}>
                        <Input
                            id={limitId}
                            type="number"
                            min={1}
                            step={1}
                            placeholder={t('shared.smartPlaylist.noLimit')}
                            value={limit}
                            onChange={(event) => setLimit(event.target.value)}
                        />
                    </Field>
                </div>
                <p className={styles.note} aria-live="polite">
                    {count !== null && `${t('shared.smartPlaylist.matching', { count })} `}
                    {t('shared.smartPlaylist.deviceNote')}
                </p>
            </form>
        </Modal>
    );
}

export function SmartPlaylistModal() {
    const state = useModals((modals) => modals.smartForm);
    if (!state) return null;
    return <SmartPlaylistForm key={state.playlist?.id ?? 'new'} playlist={state.playlist} />;
}
