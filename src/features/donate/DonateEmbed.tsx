import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import styles from './Donate.module.css';

const DONATE_ORIGIN = 'https://apiv2.monochrome.st';

export function DonateEmbed({ path, onPath }: { path: string; onPath: (path: string) => void }) {
    const { t } = useTranslation();
    const [height, setHeight] = useState(560);
    const latest = useRef(onPath);
    useEffect(() => {
        latest.current = onPath;
    });
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== DONATE_ORIGIN || event.source !== frame.current?.contentWindow) return;
            const data = event.data;
            if (!data || data.type !== 'monochrome:donate') return;
            if (typeof data.height === 'number' && data.height > 0) setHeight(Math.min(data.height, 4000));
            if (typeof data.path === 'string') latest.current(data.path);
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    return (
        <iframe
            ref={frame}
            className={styles.embed}
            src={`${DONATE_ORIGIN}/donate/${encodeURIComponent(path)}`}
            title={t('account.donate.title')}
            style={{ height }}
            allow="clipboard-write"
        />
    );
}
