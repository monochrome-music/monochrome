const agent = typeof navigator === 'undefined' ? '' : navigator.userAgent.toLowerCase();

export const isIos =
    /iphone|ipad|ipod|applevision/.test(agent) ||
    (agent.includes('mac') && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);

export const isSafari =
    agent.includes('safari') &&
    !agent.includes('chrome') &&
    !agent.includes('crios') &&
    !agent.includes('android') &&
    !agent.includes('linux');

interface PlatformInfo {
    platform?: string;
    userAgent?: string;
}

export const detectWebKitGtk = (nav: PlatformInfo, hasMessageHandlers: boolean): boolean => {
    const ua = String(nav.userAgent ?? '').toLowerCase();
    if (!/linux/i.test(nav.platform ?? '') || /android/.test(ua)) return false;
    return hasMessageHandlers || (ua.includes('applewebkit') && !/chrome|chromium|edg/.test(ua));
};

export const isWebKitGtk =
    typeof window !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    detectWebKitGtk(navigator, !!(window as { webkit?: { messageHandlers?: unknown } }).webkit?.messageHandlers);
