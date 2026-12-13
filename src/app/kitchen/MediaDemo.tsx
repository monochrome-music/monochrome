import { Heart, ListPlus, MoreHorizontal, Play, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'wouter';
import { Button } from '@/ui/controls/Button';
import { IconButton } from '@/ui/controls/IconButton';
import { Badge } from '@/ui/display/Badge';
import { MediaCard } from '@/ui/media/MediaCard';
import { MediaCardSkeleton } from '@/ui/media/MediaCardSkeleton';
import { MediaGrid } from '@/ui/media/MediaGrid';
import { Shelf } from '@/ui/media/Shelf';
import { MenuItem, MenuSeparator } from '@/ui/overlay/MenuItem';
import { PageHeader } from '@/ui/page/PageHeader';
import { Section } from '@/ui/page/Section';
import { TrackList } from '@/ui/tracks/TrackList';
import { TrackRow } from '@/ui/tracks/TrackRow';
import { TrackRowSkeleton } from '@/ui/tracks/TrackRowSkeleton';
import { COVERS } from './demoData';

const TRACKS = [
    { title: 'Everything In Its Right Place', duration: '4:11', explicit: false },
    { title: 'Kid A', duration: '4:44', explicit: false },
    { title: 'The National Anthem', duration: '5:51', explicit: true },
    {
        title: 'How to Disappear Completely and Never Be Found Again in the Endless Night',
        duration: '5:56',
        explicit: false,
    },
];

const renderMenu = () => (
    <>
        <MenuItem icon={<ListPlus />}>Add to queue</MenuItem>
        <MenuItem icon={<Heart />}>Like</MenuItem>
        <MenuSeparator />
        <MenuItem icon={<Trash2 />} danger>
            Remove from playlist
        </MenuItem>
    </>
);

function TrackListSection() {
    const [current, setCurrent] = useState(1);
    const [playing, setPlaying] = useState(true);

    const play = (index: number) => {
        if (index === current) setPlaying(!playing);
        else {
            setCurrent(index);
            setPlaying(true);
        }
    };

    return (
        <Section title="Track list" id="tracks">
            <TrackList showAlbum label="Album tracks">
                {TRACKS.map((track, index) => (
                    <TrackRow
                        key={track.title}
                        index={index + 1}
                        title={track.title}
                        explicit={track.explicit}
                        artists={<Link href="/artist/1">Radiohead</Link>}
                        album={<Link href="/album/1">Kid A</Link>}
                        duration={track.duration}
                        active={index === current}
                        playing={index === current && playing}
                        onPlay={() => play(index)}
                        renderMenu={renderMenu}
                    />
                ))}
                <TrackRow
                    index={5}
                    title="Unavailable track"
                    artists="Radiohead"
                    duration="3:30"
                    unavailable
                    album="Kid A"
                />
                <TrackRowSkeleton showAlbum />
            </TrackList>
            <TrackList label="Tracks with covers">
                {TRACKS.slice(0, 3).map((track, index) => (
                    <TrackRow
                        key={track.title}
                        cover={COVERS[index]}
                        title={track.title}
                        explicit={track.explicit}
                        artists="Radiohead"
                        duration={track.duration}
                        selected={index === 2}
                        onPlay={() => {}}
                        actions={<IconButton label="Like" icon={<Heart />} size="sm" />}
                        renderMenu={renderMenu}
                    />
                ))}
            </TrackList>
        </Section>
    );
}

export function MediaDemo() {
    return (
        <>
            <Section title="Page header" id="page-header">
                <PageHeader
                    type="Album"
                    title="Kid A"
                    cover={COVERS[0]}
                    backdrop={COVERS[0]}
                    meta={[<Link href="/artist/1">Radiohead</Link>, '2000', '10 tracks', '49 min']}
                    actions={
                        <>
                            <Button variant="primary" pill size="lg" icon={<Play />}>
                                Play
                            </Button>
                            <IconButton label="Shuffle" icon={<Shuffle />} variant="outline" round />
                            <IconButton label="Like" icon={<Heart />} variant="outline" round />
                            <IconButton label="More" icon={<MoreHorizontal />} variant="outline" round />
                        </>
                    }
                />
            </Section>
            <Shelf title="Recently played" href="/recent">
                {COVERS.map((cover, index) => (
                    <MediaCard
                        key={cover}
                        title={`Album ${index + 1}`}
                        subtitle="Artist name"
                        cover={cover}
                        href={`/album/${index}`}
                        onPlay={() => {}}
                        isPlaying={index === 0}
                    />
                ))}
                {COVERS.map((cover, index) => (
                    <MediaCard
                        key={`artist-${cover}`}
                        title={`Artist ${index + 1}`}
                        subtitle="Artist"
                        cover={cover}
                        round
                        href="/artist/1"
                        onPlay={() => {}}
                    />
                ))}
            </Shelf>
            <Section title="Grid" id="grid" href="/library" seeAllLabel="Show all">
                <MediaGrid>
                    <MediaCard
                        title="With badge and actions"
                        subtitle="Playlist • 42 tracks"
                        collage={COVERS.slice(0, 4)}
                        onClick={() => {}}
                        onPlay={() => {}}
                        badge={<Badge variant="solid">Hi-Res</Badge>}
                        actions={<IconButton label="Like" icon={<Heart />} variant="glass" round size="sm" />}
                    />
                    <MediaCard title="No cover" subtitle="Folder" onClick={() => {}} />
                    <MediaCard title="Round artist" subtitle="Artist" cover={COVERS[3]} round href="/artist/2" />
                    <MediaCardSkeleton />
                    <MediaCardSkeleton round />
                </MediaGrid>
            </Section>
            <TrackListSection />
        </>
    );
}
