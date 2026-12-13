import { PageHeader } from '@/ui/page/PageHeader';
import { ControlsDemo } from './ControlsDemo';
import { DisplayDemo } from './DisplayDemo';
import { MediaDemo } from './MediaDemo';
import { OverlayDemo } from './OverlayDemo';

export default function Kitchen() {
    return (
        <>
            <PageHeader title="UI kit" description="Every shared component in its states." />
            <MediaDemo />
            <ControlsDemo />
            <DisplayDemo />
            <OverlayDemo />
        </>
    );
}
