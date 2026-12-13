import { describe, expect, it } from 'vitest';
import { groupSocialLinks, splitSocialGroups } from './group';

describe('groupSocialLinks', () => {
    it('groups links by service in service order', () => {
        const groups = groupSocialLinks([
            'https://www.instagram.com/artist/',
            'https://open.spotify.com/artist/1',
            'https://music.youtube.com/channel/abc',
            'https://www.youtube.com/@artist',
        ]);
        expect(groups.map((group) => group.key)).toEqual(['ytmusic', 'youtube', 'instagram', 'spotify']);
        expect(groups[2]).toEqual({
            key: 'instagram',
            label: 'Instagram',
            order: 3,
            links: [{ url: 'https://www.instagram.com/artist/', text: 'instagram.com/artist' }],
        });
    });

    it('drops duplicates, hidden hosts, non-http and invalid urls', () => {
        const groups = groupSocialLinks([
            'https://twitter.com/artist',
            'https://www.twitter.com/artist/',
            'https://m.twitter.com/Artist',
            'https://tidal.com/artist/1',
            'ftp://example.com/file',
            'not a url',
        ]);
        expect(groups).toHaveLength(1);
        expect(groups[0]?.links).toEqual([{ url: 'https://twitter.com/artist', text: 'twitter.com/artist' }]);
    });

    it('collects unknown hosts into a trailing website group', () => {
        const groups = groupSocialLinks(['https://artist.example/', 'https://other.example/a%20b', 'https://x.com/a']);
        expect(groups.map((group) => group.key)).toEqual(['x', 'web']);
        expect(groups[1]?.links.map((link) => link.text)).toEqual(['artist.example', 'other.example/a b']);
    });
});

describe('splitSocialGroups', () => {
    const groupsFor = (hosts: string[]) => groupSocialLinks(hosts.map((host) => `https://${host}/a`));

    it('keeps at most seven primary services and moves the rest to more', () => {
        const { primary, rest } = splitSocialGroups(
            groupsFor([
                'open.spotify.com',
                'music.apple.com',
                'youtube.com',
                'music.youtube.com',
                'instagram.com',
                'x.com',
                'tiktok.com',
                'facebook.com',
                'discogs.com',
            ])
        );
        expect(primary).toHaveLength(7);
        expect(rest.map((group) => group.key)).toEqual(['applemusic', 'discogs']);
    });

    it('promotes a single leftover group into the primary row', () => {
        const { primary, rest } = splitSocialGroups(groupsFor(['open.spotify.com', 'discogs.com']));
        expect(primary.map((group) => group.key)).toEqual(['spotify', 'discogs']);
        expect(rest).toEqual([]);
    });
});
