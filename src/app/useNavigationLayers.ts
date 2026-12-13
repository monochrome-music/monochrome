import { useEffect, useRef } from 'react';
import { useLocation } from 'wouter';
import { getSettingValue } from '@/stores/settings';
import { closeAllLayers, hasOpenLayers } from '@/ui/overlay/useLayer';

const currentUrl = () => `${window.location.pathname}${window.location.search}`;

export const useNavigationLayers = (): void => {
    const [location] = useLocation();
    const shown = useRef(currentUrl());

    useEffect(() => {
        shown.current = currentUrl();
        if (getSettingValue('closeModalsOnNavigation')) closeAllLayers();
    }, [location]);

    useEffect(() => {
        const onPopState = (event: PopStateEvent) => {
            if (!getSettingValue('interceptBackToCloseModals') || !hasOpenLayers()) return;
            event.stopImmediatePropagation();
            closeAllLayers();
            window.history.pushState(window.history.state, '', shown.current);
        };
        window.addEventListener('popstate', onPopState, { capture: true });
        return () => window.removeEventListener('popstate', onPopState, { capture: true });
    }, []);
};
