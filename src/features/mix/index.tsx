import { Unavailable } from '@/features/shared';

export default function MixPage() {
    return (
        <>
            <title>Mix unavailable</title>
            <Unavailable description="Mixes are not available from the current catalog." />
        </>
    );
}
