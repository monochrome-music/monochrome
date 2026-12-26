import { useId, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { collageImages } from '@/engine/storage/playlists';
import { importToLiked } from '@/engine/import';
import type { Track } from '@/engine/types';
import { i18n } from '@/i18n';
import { isAbortError } from '@/lib/async';
import { useAuth } from '@/stores/auth';
import { useLibrary } from '@/stores/library';
import { Button, Cover, Input, Modal, Switch, Textarea, toast } from '@/ui';
import styles from './FormModal.module.css';
import { closePlaylistForm, useModals, type PlaylistForm } from './modals';
import { userPlaylistPath } from './paths';
import { CoverField } from './playlistCover/CoverField';
import { ImportProgressView } from './playlistImport/ImportProgressView';
import { ImportSection } from './playlistImport/ImportSection';
import { reportImport } from './playlistImport/missingStore';
import type { ImportOutcome } from './playlistImport/runImport';
import { hasImport, usePlaylistImport } from './playlistImport/usePlaylistImport';
import { useCovers } from '@/stores/customCovers';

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
    if (imported?.librarySummary && !imported.tracks.length && !tracks.length) {
        reportImport(values.name, imported);
        return null;
    }
    if (imported && !imported.tracks.length) throw new Error(i18n.t('shared.playlistForm.noValidTracks'));
    const created = await useLibrary
        .getState()
        .createPlaylist(
            values.name || imported?.title || i18n.t('common.nouns.playlist'),
            [...tracks, ...(imported?.tracks ?? [])],
            {
                description: values.description,
                cover: values.cover || null,
                link: imported?.link,
            }
        );
    toast.success(i18n.t('shared.playlistForm.created', { name: created.name }));
    if (imported) reportImport(created.name, imported);
    return created;
};

const importLiked = async (runImport: () => Promise<ImportOutcome | null>) => {
    const imported = await runImport();
    if (!imported?.tracks.length) throw new Error(i18n.t('shared.playlistForm.noValidTracks'));
    const { added, failed } = await importToLiked(imported.tracks);
    toast.success(added ? i18n.t('shared.actions.likedMany', { count: added }) : i18n.t('shared.actions.alreadyLiked'));
    reportImport(i18n.t('library.tabs.likedTracks'), { ...imported, failed: imported.failed + failed });
};

interface IdentityFieldsProps {
    ids: { name: string; description: string };
    cover: string;
    tracks: readonly Track[];
    name: string;
    onNameChange: (name: string) => void;
    nameOptional: boolean;
    description: string;
    onDescriptionChange: (description: string) => void;
}

function IdentityFields({
    ids,
    cover,
    tracks,
    name,
    onNameChange,
    nameOptional,
    description,
    onDescriptionChange,
}: IdentityFieldsProps) {
    const covers = useCovers();
    const { t } = useTranslation();
    return (
        <div className={styles.identity}>
            <Cover
                src={covers.cover(cover.trim() || null, 320)}
                collage={collageImages(tracks).map((image) => covers.cover(image, 160))}
                className={styles.preview}
            />
            <div className={styles.fields}>
                <Input
                    id={ids.name}
                    aria-label={t('shared.form.name')}
                    className={styles.name}
                    value={name}
                    onChange={(event) => onNameChange(event.target.value)}
                    placeholder={t('shared.playlistForm.namePlaceholder')}
                    data-autofocus
                    required={!nameOptional}
                />
                <Textarea
                    id={ids.description}
                    aria-label={t('shared.playlistForm.description')}
                    className={styles.description}
                    value={description}
                    onChange={(event) => onDescriptionChange(event.target.value)}
                    placeholder={t('shared.playlistForm.descriptionPlaceholder')}
                    rows={3}
                />
            </div>
        </div>
    );
}

function PublicToggle({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
    const signedIn = useAuth((state) => state.user !== null);
    const { t } = useTranslation();
    return (
        <label className={styles.toggle}>
            <span className={styles.toggleText}>
                <span>{t('shared.playlistForm.public')}</span>
                <span className={styles.toggleHint}>
                    {signedIn ? t('shared.playlistForm.publicHint') : t('shared.playlistForm.publicSignIn')}
                </span>
            </span>
            <Switch checked={checked && signedIn} disabled={!signedIn} onCheckedChange={onChange} />
        </label>
    );
}

const trackCountLabel = (form: PlaylistForm) => {
    if (form.mode !== 'create' || !form.tracks.length) return undefined;
    return i18n.t('shared.playlistForm.tracksAdded', { count: form.tracks.length });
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
    const { t } = useTranslation();
    const { kind, toLiked } = playlistImport.choice;
    const importing = form.mode === 'create' && hasImport(playlistImport.choice);
    const linked = importing && kind === 'link';
    const ready = toLiked ? importing : linked || name.trim() !== '';
    const createTitle = toLiked ? t('shared.import.likedTitle') : t('shared.playlistForm.createTitle');
    const createLabel = toLiked ? t('shared.import.action') : t('common.actions.create');

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        const values = {
            name: name.trim(),
            description: description.trim(),
            cover: cover.trim(),
            isPublic: isPublic && signedIn,
        };
        if (!ready) return;
        setSaving(true);
        try {
            if (form.mode === 'edit') {
                await useLibrary
                    .getState()
                    .updatePlaylist(form.playlist.id, { ...values, cover: values.cover || null });
                toast.success(t('shared.playlistForm.updated'));
            } else if (toLiked) {
                await importLiked(playlistImport.run);
                navigate('/library');
            } else {
                const created = await createPlaylist(form.tracks, values, playlistImport.run);
                navigate(created ? userPlaylistPath(created.id) : '/library');
            }
            closePlaylistForm();
        } catch (error) {
            setSaving(false);
            if (isAbortError(error)) return;
            toast.error(t(toLiked ? 'shared.import.likedFailed' : 'shared.playlistForm.saveFailed'), {
                description: error instanceof Error ? error.message : undefined,
            });
        }
    };

    return (
        <Modal
            open
            onClose={playlistImport.progress ? () => undefined : closePlaylistForm}
            title={form.mode === 'edit' ? t('shared.playlistForm.editTitle') : createTitle}
            description={trackCountLabel(form)}
            footer={
                <>
                    <Button variant="ghost" onClick={closePlaylistForm}>
                        {t('common.actions.cancel')}
                    </Button>
                    <Button
                        variant="primary"
                        type="submit"
                        form={ids.formId}
                        loading={saving}
                        disabled={!ready || uploading}
                    >
                        {form.mode === 'edit' ? t('common.actions.save') : createLabel}
                    </Button>
                </>
            }
        >
            <form id={ids.formId} className={styles.form} onSubmit={submit}>
                {!toLiked && (
                    <>
                        <IdentityFields
                            ids={ids}
                            cover={cover}
                            tracks={tracks}
                            name={name}
                            onNameChange={setName}
                            nameOptional={linked}
                            description={description}
                            onDescriptionChange={setDescription}
                        />
                        <CoverField id={ids.cover} value={cover} onChange={setCover} onUploadingChange={setUploading} />
                    </>
                )}
                {form.mode === 'create' && (
                    <ImportSection
                        choice={playlistImport.choice}
                        onChange={(choice) => {
                            playlistImport.setChoice(choice);
                            if (choice.file && !name.trim()) setName(choice.file.name.replace(/\.[^.]+$/, ''));
                        }}
                        disabled={saving}
                        canLike={!form.tracks.length}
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
