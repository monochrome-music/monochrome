import { ByteVector } from '@dantheman827/taglib-ts/byteVector.js';
import type { FileRef } from '@dantheman827/taglib-ts/fileRef.js';
import { FlacFile } from '@dantheman827/taglib-ts/flac/flacFile.js';
import { Mp4File } from '@dantheman827/taglib-ts/mp4/mp4File.js';
import { Mp4Item } from '@dantheman827/taglib-ts/mp4/mp4Tag.js';
import { MpegFile } from '@dantheman827/taglib-ts/mpeg/mpegFile.js';
import { OggVorbisFile } from '@dantheman827/taglib-ts/ogg/vorbis/vorbisFile.js';
import type { PropertyMap } from '@dantheman827/taglib-ts/toolkit/propertyMap.js';
import { Variant } from '@dantheman827/taglib-ts/toolkit/variant.js';
import type { TagData } from './protocol';

const MP4_STIK_NORMAL = 1;
const FRONT_COVER = 3;

const numbered = (value: number | undefined, total: number | undefined, combined: boolean) =>
    combined && total ? `${value}/${total}` : String(value);

const writeNumbers = (props: PropertyMap, tags: TagData, combined: boolean) => {
    if (tags.trackNumber) props.replace('TRACKNUMBER', [numbered(tags.trackNumber, tags.totalTracks, combined)]);
    if (!combined && tags.totalTracks) props.replace('TRACKTOTAL', [String(tags.totalTracks)]);
    if (tags.discNumber) props.replace('DISCNUMBER', [numbered(tags.discNumber, tags.totalDiscs, combined)]);
    if (!combined && tags.totalDiscs) props.replace('DISCTOTAL', [String(tags.totalDiscs)]);
};

const writeText = (props: PropertyMap, tags: TagData, multiArtist: boolean) => {
    const artists = tags.artists ?? [];
    if (tags.title) props.replace('TITLE', [tags.title]);
    if (artists.length) props.replace('ARTIST', multiArtist ? [...artists] : [artists.join('; ')]);
    if (tags.albumTitle) props.replace('ALBUM', [tags.albumTitle]);
    if (tags.albumArtist) props.replace('ALBUMARTIST', [tags.albumArtist]);
    const year = Number(tags.releaseDate?.split('-')[0]);
    if (tags.releaseDate && Number.isFinite(year)) props.replace('DATE', [String(year)]);
    if (tags.copyright) props.replace('COPYRIGHT', [tags.copyright]);
    if (tags.isrc) props.replace('ISRC', [tags.isrc]);
    if (tags.upc) props.replace('UPC', [tags.upc]);
    if (tags.lyrics) props.replace('LYRICS', [tags.lyrics.replace(/\r/g, '').replace(/\n/g, '\r\n')]);
    for (const [key, value] of Object.entries(tags.extra ?? {})) if (value) props.replace(key, [value]);
};

export const writeTags = (ref: FileRef, tags: TagData): void => {
    const file = ref.file();
    const mp4 = file instanceof Mp4File ? file.tag() : null;
    const multiArtist =
        !!tags.writeArtistsSeparately &&
        (file instanceof FlacFile || file instanceof OggVorbisFile || file instanceof Mp4File);
    const props = ref.properties();
    writeText(props, tags, multiArtist);
    writeNumbers(props, tags, file instanceof Mp4File || file instanceof MpegFile);
    if (tags.explicit !== undefined && !mp4) props.replace('ITUNESADVISORY', [tags.explicit ? '1' : '0']);
    ref.setProperties(props);
    if (mp4) {
        if (tags.isrc) mp4.setItem('xid ', Mp4Item.fromStringList([`:isrc:${tags.isrc}`]));
        if (tags.explicit !== undefined) mp4.setItem('rtng', Mp4Item.fromByte(tags.explicit ? 1 : 0));
        mp4.setItem('stik', Mp4Item.fromByte(MP4_STIK_NORMAL));
    }
    if (!tags.cover) return;
    const picture = new Map<string, Variant>([
        ['data', Variant.fromByteVector(ByteVector.fromByteArray(tags.cover.data))],
        ['mimeType', Variant.fromString(tags.cover.type)],
        ['pictureType', Variant.fromInt(FRONT_COVER)],
    ]);
    ref.setComplexProperties('PICTURE', [picture]);
};
