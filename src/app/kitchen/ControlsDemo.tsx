import { Heart, Plus, Shuffle, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/ui/controls/Button';
import { Checkbox } from '@/ui/controls/Checkbox';
import { Field } from '@/ui/controls/Field';
import { IconButton } from '@/ui/controls/IconButton';
import { Input } from '@/ui/controls/Input';
import { SearchInput } from '@/ui/controls/SearchInput';
import { Select } from '@/ui/controls/Select';
import { Slider } from '@/ui/controls/Slider';
import { Switch } from '@/ui/controls/Switch';
import { Tabs } from '@/ui/controls/Tabs';
import { Textarea } from '@/ui/controls/Textarea';
import { Section } from '@/ui/page/Section';
import { Group } from './Group';

const formatTime = (value: number) => {
    const seconds = Math.round(value * 240);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

function ButtonGroups() {
    return (
        <>
            <Group title="Buttons">
                <Button variant="primary" pill icon={<Shuffle />}>
                    Shuffle
                </Button>
                <Button variant="primary">Primary</Button>
                <Button>Secondary</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger" icon={<Trash2 />}>
                    Delete
                </Button>
                <Button loading>Loading</Button>
                <Button disabled>Disabled</Button>
                <Button size="sm">Small</Button>
                <Button size="lg" variant="primary" pill>
                    Large
                </Button>
            </Group>
            <Group title="Icon buttons">
                <IconButton label="Like" icon={<Heart />} />
                <IconButton label="Like" icon={<Heart />} active />
                <IconButton label="Add" icon={<Plus />} variant="secondary" />
                <IconButton label="Add" icon={<Plus />} variant="outline" round />
                <IconButton label="Add" icon={<Plus />} variant="primary" round size="lg" />
                <IconButton label="Add" icon={<Plus />} variant="glass" round size="sm" />
                <IconButton label="Add" icon={<Plus />} disabled />
            </Group>
        </>
    );
}

function InputsGroup() {
    const [query, setQuery] = useState('');
    const [quality, setQuality] = useState('lossless');

    return (
        <Group title="Inputs" column>
            <SearchInput value={query} onValueChange={setQuery} placeholder="Search for tracks, artists, albums..." />
            <Field label="Display name" htmlFor="kitchen-name" hint="Shown on your profile.">
                <Input id="kitchen-name" placeholder="Your name" />
            </Field>
            <Field label="Username" htmlFor="kitchen-user" error="That username is taken.">
                <Input id="kitchen-user" defaultValue="monochrome" invalid />
            </Field>
            <Field label="Streaming quality" htmlFor="kitchen-quality">
                <Select
                    id="kitchen-quality"
                    value={quality}
                    onValueChange={setQuality}
                    options={[
                        { value: 'hires', label: 'Hi-Res Lossless' },
                        { value: 'lossless', label: 'Lossless' },
                        { value: 'high', label: 'High (320kbps)' },
                    ]}
                />
            </Field>
            <Field label="Bio" htmlFor="kitchen-bio">
                <Textarea id="kitchen-bio" placeholder="Tell people about yourself" rows={3} />
            </Field>
        </Group>
    );
}

export function ControlsDemo() {
    const [enabled, setEnabled] = useState(true);
    const [checked, setChecked] = useState(false);
    const [volume, setVolume] = useState(0.7);
    const [seek, setSeek] = useState(0.35);
    const [tab, setTab] = useState<'tracks' | 'albums' | 'artists'>('tracks');

    return (
        <Section title="Controls" id="controls">
            <ButtonGroups />
            <Group title="Tabs">
                <Tabs
                    label="Search results"
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'tracks', label: 'Tracks' },
                        { value: 'albums', label: 'Albums' },
                        { value: 'artists', label: 'Artists' },
                    ]}
                />
                <Tabs
                    label="Search results pill"
                    variant="pill"
                    value={tab}
                    onChange={setTab}
                    items={[
                        { value: 'tracks', label: 'Tracks' },
                        { value: 'albums', label: 'Albums' },
                        { value: 'artists', label: 'Artists', disabled: true },
                    ]}
                />
            </Group>
            <InputsGroup />
            <Group title="Toggles">
                <Switch checked={enabled} onCheckedChange={setEnabled} label="Crossfade" />
                <Switch checked={!enabled} onCheckedChange={(next) => setEnabled(!next)} label="Small" size="sm" />
                <Checkbox checked={checked} onCheckedChange={setChecked} label="Remember me" />
                <Checkbox checked={false} indeterminate onCheckedChange={() => {}} label="Indeterminate" />
                <Checkbox checked disabled onCheckedChange={() => {}} label="Disabled" />
            </Group>
            <Group title="Sliders" column>
                <Slider label="Seek" value={seek} onChange={setSeek} formatValue={formatTime} showTooltip />
                <Slider
                    label="Volume"
                    value={volume}
                    onChange={setVolume}
                    size="sm"
                    formatValue={(value) => `${Math.round(value * 100)}%`}
                />
                <Slider label="Disabled" value={0.5} onChange={() => {}} disabled />
            </Group>
        </Section>
    );
}
