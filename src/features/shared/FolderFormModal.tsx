import { useId, useState, type FormEvent } from 'react';
import type { UserFolder } from '@/engine/types';
import { errorMessage } from '@/lib/error';
import { useLibrary } from '@/stores/library';
import { Button, Field, Input, Modal, toast } from '@/ui';
import styles from './FormModal.module.css';
import { closeFolderForm, useModals } from './modals';

function FolderFormBody({ folder }: { folder: UserFolder | null }) {
    const [name, setName] = useState(folder?.name ?? '');
    const [cover, setCover] = useState(folder?.cover ?? '');
    const [saving, setSaving] = useState(false);
    const ids = { name: useId(), cover: useId(), form: useId() };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) return;
        setSaving(true);
        const library = useLibrary.getState();
        try {
            if (folder) await library.updateFolder(folder.id, { name: trimmed, cover: cover.trim() || null });
            else await library.createFolder(trimmed, cover.trim() || null);
            toast.success(folder ? 'Folder updated' : `Created ${trimmed}`);
            closeFolderForm();
        } catch (error) {
            toast.error('Could not save folder', { description: errorMessage(error) });
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            onClose={closeFolderForm}
            title={folder ? 'Edit folder' : 'Create folder'}
            size="sm"
            footer={
                <>
                    <Button variant="ghost" onClick={closeFolderForm}>
                        Cancel
                    </Button>
                    <Button variant="primary" type="submit" form={ids.form} loading={saving} disabled={!name.trim()}>
                        {folder ? 'Save' : 'Create'}
                    </Button>
                </>
            }
        >
            <form id={ids.form} className={styles.form} onSubmit={submit}>
                <Field label="Name" htmlFor={ids.name}>
                    <Input
                        id={ids.name}
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="My folder"
                        data-autofocus
                        required
                    />
                </Field>
                <Field label="Cover image URL" htmlFor={ids.cover} hint="Optional">
                    <Input
                        id={ids.cover}
                        type="url"
                        value={cover}
                        onChange={(event) => setCover(event.target.value)}
                        placeholder="https://"
                    />
                </Field>
            </form>
        </Modal>
    );
}

export function FolderFormModal() {
    const form = useModals((state) => state.folderForm);
    if (!form) return null;
    return <FolderFormBody key={form.folder?.id ?? 'create'} folder={form.folder} />;
}
