import { Inbox } from 'lucide-react';
import { siDiscord, siGithub } from 'simple-icons';
import { Button } from '@/ui/controls/Button';
import { Avatar } from '@/ui/display/Avatar';
import { Badge, ExplicitBadge } from '@/ui/display/Badge';
import { BrandIcon } from '@/ui/display/BrandIcon';
import { Card } from '@/ui/display/Card';
import { Cover } from '@/ui/display/Cover';
import { EmptyState } from '@/ui/display/EmptyState';
import { PlayingIndicator } from '@/ui/display/PlayingIndicator';
import { Skeleton } from '@/ui/display/Skeleton';
import { Spinner } from '@/ui/display/Spinner';
import { TextLink } from '@/ui/display/TextLink';
import { Spacer, Stack } from '@/ui/layout/Stack';
import { Section } from '@/ui/page/Section';
import { COVERS } from './demoData';
import { Group } from './Group';
import styles from './Kitchen.module.css';

export function DisplayDemo() {
    return (
        <Section title="Display" id="display">
            <Group title="Badges">
                <Badge>Subtle</Badge>
                <Badge variant="outline">Outline</Badge>
                <Badge variant="solid">Solid</Badge>
                <Badge variant="danger">Danger</Badge>
                <Badge size="md">Hi-Res</Badge>
                <ExplicitBadge />
            </Group>
            <Group title="Loading">
                <Spinner size="sm" />
                <Spinner />
                <Spinner size="lg" />
                <PlayingIndicator />
                <PlayingIndicator paused />
                <Stack gap={2} className={styles.demoBox}>
                    <Skeleton height="1rem" width="80%" radius="sm" />
                    <Skeleton height="0.875rem" width="50%" radius="sm" />
                </Stack>
            </Group>
            <Group title="Avatars and covers">
                <Avatar name="Monochrome" size="sm" />
                <Avatar name="Ada" />
                <Avatar name="Broken" src="/missing.png" size="lg" />
                <Avatar name="Cover" src={COVERS[0]} size="xl" />
                <Cover src={COVERS[1]} size="lg" />
                <Cover src={null} size="lg" />
                <Cover collage={COVERS.slice(0, 4)} size="lg" />
                <Cover collage={COVERS.slice(0, 3)} size="lg" />
                <Cover src={COVERS[2]} size="lg" round />
            </Group>
            <Group title="Links and brand icons">
                <TextLink href="/library">Default link</TextLink>
                <TextLink href="/library" tone="muted">
                    Muted link
                </TextLink>
                <BrandIcon icon={siDiscord} size={20} />
                <BrandIcon icon={siGithub} size={20} />
            </Group>
            <Group title="Card and stack">
                <Card className={styles.demoBox}>
                    <Stack gap={2}>
                        <strong>Card</strong>
                        <span>Plain surface container.</span>
                    </Stack>
                </Card>
                <Card className={styles.demoBox} interactive padding="lg">
                    <Stack direction="row" gap={2}>
                        <span>Interactive</span>
                        <Spacer />
                        <Badge>New</Badge>
                    </Stack>
                </Card>
            </Group>
            <Group title="Empty state" column>
                <Card padding="none">
                    <EmptyState
                        icon={<Inbox />}
                        title="No playlists yet"
                        description="Create a playlist to start collecting your favourite tracks."
                        action={<Button variant="primary">Create playlist</Button>}
                    />
                </Card>
            </Group>
        </Section>
    );
}
