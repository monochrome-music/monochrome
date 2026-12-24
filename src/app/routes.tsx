import { Compass } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Route, Switch, useLocation } from 'wouter';
import { EmptyState } from '@/ui/display/EmptyState';
import { Spinner } from '@/ui/display/Spinner';
import { PageTransition } from '@/ui/motion/PageTransition';
import { RouteBoundary } from './RouteBoundary';
import styles from './routes.module.css';

const Home = lazy(() => import('@/features/home'));
const Search = lazy(() => import('@/features/search'));
const Album = lazy(() => import('@/features/album'));
const Artist = lazy(() => import('@/features/artist'));
const Playlist = lazy(() => import('@/features/playlist'));
const UserPlaylist = lazy(() => import('@/features/userplaylist'));
const Folder = lazy(() => import('@/features/folder'));
const Mix = lazy(() => import('@/features/mix'));
const Track = lazy(() => import('@/features/track'));
const Library = lazy(() => import('@/features/library'));
const Recent = lazy(() => import('@/features/recent'));
const Unreleased = lazy(() => import('@/features/unreleased'));
const Podcasts = lazy(() => import('@/features/podcasts'));
const Parties = lazy(() => import('@/features/parties'));
const Party = lazy(() => import('@/features/party'));
const Join = lazy(() => import('@/features/join'));
const Donate = lazy(() => import('@/features/donate'));
const Settings = lazy(() => import('@/features/settings'));
const About = lazy(() => import('@/features/about'));
const Download = lazy(() => import('@/features/download'));
const Account = lazy(() => import('@/features/account'));
const Profile = lazy(() => import('@/features/profile'));
const ResetPassword = lazy(() => import('@/features/reset-password'));
const Kitchen = import.meta.env.DEV ? lazy(() => import('./kitchen/Kitchen')) : null;

function NotFound() {
    const { t } = useTranslation();
    return (
        <EmptyState
            icon={<Compass />}
            title={t('shell.notFound.title')}
            description={t('shell.notFound.description')}
            action={
                <Link href="/" className={styles.homeLink}>
                    {t('shell.notFound.goHome')}
                </Link>
            }
        />
    );
}

function Fallback() {
    return (
        <div className={styles.fallback}>
            <Spinner />
        </div>
    );
}

export function AppRoutes() {
    const [location] = useLocation();
    return (
        <RouteBoundary resetKey={location}>
            <Suspense fallback={<Fallback />}>
                <PageTransition>
                    <Switch>
                        <Route path="/" component={Home} />
                        <Route path="/search/:query" component={Search} />
                        <Route path="/album/:id" component={Album} />
                        <Route path="/album/:provider/:id" component={Album} />
                        <Route path="/artist/:id" component={Artist} />
                        <Route path="/artist/:provider/:id" component={Artist} />
                        <Route path="/playlist/:id" component={Playlist} />
                        <Route path="/playlist/:provider/:id" component={Playlist} />
                        <Route path="/userplaylist/:id" component={UserPlaylist} />
                        <Route path="/folder/:id" component={Folder} />
                        <Route path="/mix/:id" component={Mix} />
                        <Route path="/mix/:provider/:id" component={Mix} />
                        <Route path="/track/:id" component={Track} />
                        <Route path="/track/:provider/:id" component={Track} />
                        <Route path="/library" component={Library} />
                        <Route path="/recent" component={Recent} />
                        <Route path="/unreleased" component={Unreleased} />
                        <Route path="/unreleased/:sheetId" component={Unreleased} />
                        <Route path="/unreleased/:sheetId/:project" component={Unreleased} />
                        <Route path="/podcasts" component={Podcasts} />
                        <Route path="/podcasts/:id" component={Podcasts} />
                        <Route path="/parties" component={Parties} />
                        <Route path="/party/:id" component={Party} />
                        <Route path="/join/:code" component={Join} />
                        <Route path="/donate" component={Donate} />
                        <Route path="/donate/manage/:sub" component={Donate} />
                        <Route path="/donate/:id" component={Donate} />
                        <Route path="/settings" component={Settings} />
                        <Route path="/about" component={About} />
                        <Route path="/download" component={Download} />
                        <Route path="/account" component={Account} />
                        <Route path="/reset-password" component={ResetPassword} />
                        <Route path={/^\/user\/@(?<username>[^/]+)\/?$/} component={Profile} />
                        {Kitchen && <Route path="/__ui" component={Kitchen} />}
                        <Route component={NotFound} />
                    </Switch>
                </PageTransition>
            </Suspense>
        </RouteBoundary>
    );
}
