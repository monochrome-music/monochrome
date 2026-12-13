import { useId, useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { collageImages } from '@/engine/storage/playlists';
import type { Track } from '@/engine/types';
import { isAbortError } from '@/lib/async';
import { useAuth } from '@/stores/auth';
import { useLibrary } from '@/stores/library';
import { Button, Cover, Input, Modal, Switch, Textarea, toast } from '@/ui';
import styles from './FormModal.module.css';
import { closePlaylistForm, useModals, type PlaylistForm } from './modals';
import { coverSrc, userPlaylistPath } from './paths';
import { CoverField } from './playlistCover/CoverField';
import { ImportProgressView } from './playlistImport/ImportProgressView';
import { ImportSection } from './playlistImport/ImportSection';
import { reportImport } from './playlistImport/missingStore';
import type { ImportOutcome } from './playlistImport/runImport';
import { usePlaylistImport } from './playlistImport/usePlaylistImport';

interface PlaylistValues {
    name: string;
    description: string;
    cover: string;
    isPublic: boolean;
}

const createPlaylist = async (
    tracks: readonly Track[],
    values: PlaylistValues,
    runImport: () => Promise<ImportOutcome | null>
) => {
    const imported = await runImport();
    if (imported && !imported.tracks.length) throw new Error('No valid tracks found in the file');
    const created = await useLibrary.getState().createPlaylist(values.name, [...tracks, ...(imported?.tracks ?? [])], {
        description: values.description,
        cover: values.cover || null,
    });
    toast.success(`Created ${created.name}`);
    if (imported) reportImport(created.name, imported);
    return created;
};

interface IdentityFieldsProps {
    ids: { name: string; description: string };
    cover: string;
    tracks: readonly Track[];
    name: string;
    onNameChange: (name: string) => void;
    description: string;
    onDescriptionChange: (description: string) => void;
}

function IdentityFields({
    ids,
    cover,
    tracks,
    name,
    onNameChange,
    description,
    onDescriptionChange,
}: IdentityFieldsProps) {
    return (
        <div className={styles.identity}>
            <Cover
                src={coverSrc(cover.trim() || null, 320)}
                collage={collageImages(tracks).map((image) => coverSrc(image, 160))}
                className={styles.preview}
            />
            <div className={styles.fields}>
                <Input
                    id={ids.name}
                    aria-label="Name"
                    className={styles.name}
                    value={name}
                    onChange={(event) => onNameChange(event.target.value)}
                    placeholder="Playlist name"
                    data-autofocus
                    required
                />
                <Textarea
                    id={ids.description}
                    aria-label="Description"
                    className={styles.description}
                    value={description}
                    onChange={(event) => onDescriptionChange(event.target.value)}
                    placeholder="Add an optional description"
                    rows={3}
                />
            </div>
        </div>
    );
}

function PublicToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
    const signedIn = useAuth((state) => state.user !== null);
    return (
        <label className={styles.toggle}>
            <span className={styles.toggleText}>
                <span>Public playlist</span>
                <span className={styles.toggleHint}>
                    {signedIn ? 'Anyone with the link can listen' : 'Sign in to make playlists public and share them'}
                </span>
            </span>
            <Switch checked={checked && signedIn} disabled={!signedIn} onCheckedChange={onChange} />
        </label>
    );
}

const trackCountLabel = (form: PlaylistForm) => {
    if (form.mode !== 'create' || !form.tracks.length) return undefined;
    return `${form.tracks.length} ${form.tracks.length === 1 ? 'track' : 'tracks'} will be added`;
};

function PlaylistFormBody({ form }: { form: PlaylistForm }) {
    const [, navigate] = useLocation();
    const initial = form.mode === 'edit' ? form.playlist : null;
    const [name, setName] = useState(initial?.name ?? '');
    const [description, setDescription] = useState(initial?.description ?? '');
    const [cover, setCover] = useState(initial?.cover ?? '');
    const [isPublic, setIsPublic] = useState(initial?.isPublic ?? false);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const signedIn = useAuth((state) => state.user !== null);
    const playlistImport = usePlaylistImport();
    const tracks = form.mode === 'edit' ? form.playlist.tracks : form.tracks;
    const ids = { name: useId(), description: useId(), cover: useId(), formId: useId() };

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const values = {
            name: name.trim(),
            description: description.trim(),
            cover: cover.trim(),
            isPublic: isPublic && signedIn,
        };
        if (!values.name) return;
        setSaving(true);
        try {
            if (form.mode === 'edit') {
                await useLibrary
                    .getState()
                    .updatePlaylist(form.playlist.id, { ...values, cover: values.cover || null });
                toast.success('Playlist updated');
            } else {
                const created = await createPlaylist(form.tracks, values, playlistImport.run);
                navigate(userPlaylistPath(created.id));
            }
            closePlaylistForm();
        } catch (error) {
            if (isAbortError(error)) return;
            toast.error('Could not save playlist', { description: error instanceof Error ? error.message : undefined });
            setSaving(false);
        }
    };

    return (
        <Modal
            open
            onClose={closePlaylistForm}
            title={form.mode === 'edit' ? 'Edit playlist' : 'Create playlist'}
            description={trackCountLabel(form)}
            footer={
                <>
                    <Button variant="ghost" onClick={closePlaylistForm}>
                        Cancel
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form={ids.formId}
                        loading={saving}
                        disabled={!name.trim() || uploading}
                    >
                        {form.mode === 'edit' ? 'Save' : 'Create'}
                    </Button>
                </>
            }
        >
            <form id={ids.formId} className={styles.form} onSubmit={submit}>
                <IdentityFields
                    ids={ids}
                    cover={cover}
                    tracks={tracks}
                    name={name}
                    onNameChange={setName}
                    description={description}
                    onDescriptionChange={setDescription}
                />
                <CoverField id={ids.cover} value={cover} onChange={setCover} onUploadingChange={setUploading} />
                {form.mode === 'create' && (
                    <ImportSection
                        choice={playlistImport.choice}
                        onChange={playlistImport.setChoice}
                        disabled={saving}
                    />
                )}
                {playlistImport.progress && <ImportProgressView progress={playlistImport.progress} />}
                {form.mode === 'edit' && <PublicToggle checked={isPublic} onChange={setIsPublic} />}
            </form>
        </Modal>
    );
}

export function PlaylistFormModal() {
    const form = useModals((state) => state.form);
    if (!form) return null;
    return (
        <PlaylistFormBody key={form.mode === 'edit' ? form.playlist.id : `create-${form.tracks.length}`} form={form} />
    );
}
