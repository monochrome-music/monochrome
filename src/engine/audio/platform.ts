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
