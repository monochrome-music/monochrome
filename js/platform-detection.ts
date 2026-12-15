/** The original user agent string before spoofing. */
export const originalUserAgent = navigator.userAgent;

/** A lowercase version of the original user agent string. */
const lowerCaseOriginalUserAgent = originalUserAgent.toLowerCase();

/** If the device is an iOS device. (iPhone, iPad, iPod, or Apple Vision) */
export const isIos =
    /iphone|ipad|ipod|applevision/.test(lowerCaseOriginalUserAgent) ||
    (lowerCaseOriginalUserAgent.includes('mac') && navigator.maxTouchPoints > 1);

/** If the browser is Safari (excluding Chrome, Chromium-based browsers, and Android browsers). */
export const isSafari =
    lowerCaseOriginalUserAgent.includes('safari') &&
    !lowerCaseOriginalUserAgent.includes('chrome') &&
    !lowerCaseOriginalUserAgent.includes('crios') &&
    !lowerCaseOriginalUserAgent.includes('android') &&
    !lowerCaseOriginalUserAgent.includes('linux');

/** If the browser is Chrome. */
export const isChrome = lowerCaseOriginalUserAgent.includes('chrome') || lowerCaseOriginalUserAgent.includes('crios');

/** If the browser is Firefox (excluding Chromium browsers with a modified user agent). */
const isFirefox = lowerCaseOriginalUserAgent.includes('firefox') && !isChrome;

export function getLocalFilesSupportInfo(): { supported: boolean; message: string | null } {
    const isFileSystemAccessSupported = 'showDirectoryPicker' in window;

    if (isFileSystemAccessSupported) {
        return { supported: true, message: null };
    }

    const brands = (navigator as { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands ?? [];
    const isBrave = brands.some((brand) => /brave/i.test(brand.brand));

    if (isBrave) {
        return {
            supported: false,
            message:
                'We’ve Detected You’re on Brave, Which Disabled the File System API by Default. Paste brave://flags/#file-system-access-api Into Your Address Bar, Change It to Enabled, and Relaunch Your Browser.',
        };
    }

    if (isSafari || isFirefox) {
        return {
            supported: false,
            message:
                'Local Files Is Only Available on Chromium-Based Browsers Because Firefox and Safari Explicitly Do Not Support the File System Access API. We Recommend <a href="https://helium.computer/" target="_blank" rel="noopener noreferrer" style="color: inherit; text-decoration: underline">Helium</a>.',
        };
    }

    return {
        supported: false,
        message:
            'Your Browser Doesn’t Support the File System Access API, Which Is Required for Local Files. We Recommend <a href="https://helium.computer/" target="_blank" rel="noopener noreferrer" style="color: inherit; text-decoration: underline">Helium</a>.',
    };
}
