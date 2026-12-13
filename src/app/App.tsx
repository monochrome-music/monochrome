import { GlobalMounts } from './mounts';
import { Providers } from './providers';
import { AppRoutes } from './routes';
import { Shell } from './shell/Shell';

export function App() {
    return (
        <Providers>
            <Shell>
                <AppRoutes />
            </Shell>
            <GlobalMounts />
        </Providers>
    );
}
