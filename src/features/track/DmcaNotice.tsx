import { ShieldAlert } from 'lucide-react';
import { EmptyState } from '@/ui';

export function DmcaNotice() {
    return (
        <EmptyState
            icon={<ShieldAlert />}
            title="Unavailable"
            description="This content is unavailable due to a DMCA notice."
        />
    );
}
