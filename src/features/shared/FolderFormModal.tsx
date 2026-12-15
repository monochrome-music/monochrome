import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { FolderKind, UserFolder } from '@/engine/types';
import { i18n } from '@/i18n';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, Field, Input, Modal, toast } from '@/ui';
import styles from './FormModal.module.css';
import { closeFolderForm, useModals } from './modals';

const URL_PLACEHOLDER = 'https://';

function FolderFormBody({ folder, kind }: { folder: UserFolder | null; kind: FolderKind }) {
    const [name, setName] = useState(folder?.name ?? '');
    const [cover, setCover] = useState(folder?.cover ?? '');
    const [saving, setSaving] = useState(false);
    const ids = { name: useId(), cover: useId(), form: useId() };
    const { t } = useTranslation();

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        setSaving(true);
        const library = useLibrary.getState();
        try {
            if (folder) await library.updateFolder(folder.id, { name: trimmed, cover: cover.trim() || null });
            else await library.createFolder(trimmed, cover.trim() || null, kind);
            toast.success(
                folder ? i18n.t('shared.folderForm.updated') : i18n.t('shared.folderForm.created', { name: trimmed })
            );
            closeFolderForm();
        } catch (error) {
            toast.error(i18n.t('shared.folderForm.saveFailed'), { description: errorMessage(error) });
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            onClose={closeFolderForm}
            title={folder ? t('shared.folderForm.editTitle') : t('shared.folderForm.createTitle')}
            size="sm"
            footer={
                <>
                    <Button variant="ghost" onClick={closeFolderForm}>
                        {t('common.actions.cancel')}
                    </Button>
                    <Button variant="primary" type="submit" form={ids.form} loading={saving} disabled={!name.trim()}>
                        {folder ? t('common.actions.save') : t('common.actions.create')}
                    </Button>
                </>
            }
        >
            <form id={ids.form} className={styles.form} onSubmit={submit}>
                <Field label={t('shared.form.name')} htmlFor={ids.name}>
                    <Input
                        id={ids.name}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder={t('shared.folderForm.namePlaceholder')}
                        data-autofocus
                        required
                    />
                </Field>
                <Field label={t('shared.folderForm.coverUrl')} htmlFor={ids.cover} hint={t('shared.form.optional')}>
                    <Input
                        id={ids.cover}
                        type="url"
                        value={cover}
                        onChange={(event) => setCover(event.target.value)}
                        placeholder={URL_PLACEHOLDER}
                    />
                </Field>
            </form>
        </Modal>
    );
}

export function FolderFormModal() {
    const form = useModals((state) => state.folderForm);
    if (!form) return null;
    return <FolderFormBody key={form.folder?.id ?? 'create'} folder={form.folder} kind={form.kind} />;
}
