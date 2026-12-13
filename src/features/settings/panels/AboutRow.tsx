import { ButtonLink } from '@/ui';
import { SettingRow } from '../rows/SettingRow';

const VERSION = import.meta.env.VITE_COMMIT_HASH ?? 'dev';

export function AboutRow() {
    return (
        <SettingRow label="Monochrome" description={`Version ${VERSION}`}>
            <ButtonLink href="https://github.com/monochrome-music/monochrome" external size="sm">
                Source
            </ButtonLink>
        </SettingRow>
    );
}
