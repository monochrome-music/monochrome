import { readString, writeString } from '../storage/local';
import type { DeviceKind } from './types';

const ENABLED_KEY = 'connect-enabled';
const DEVICE_KEY = 'connect-device-id';
const NAME_KEY = 'connect-device-name';
const NAME_MAX = 64;

const OS_PATTERNS: [RegExp, string][] = [
    [/iPhone/, 'iPhone'],
    [/iPad/, 'iPad'],
    [/Android/, 'Android'],
    [/Mac OS X/, 'Mac'],
    [/Windows/, 'Windows'],
    [/Linux/, 'Linux'],
];

const BROWSER_PATTERNS: [RegExp, string][] = [
    [/Edg\//, 'Edge'],
    [/Firefox\//, 'Firefox'],
    [/Chrome\//, 'Chrome'],
    [/Safari\//, 'Safari'],
];

const match = (ua: string, patterns: [RegExp, string][], fallback: string): string =>
    patterns.find(([pattern]) => pattern.test(ua))?.[1] ?? fallback;

export const defaultDeviceName = (ua = navigator.userAgent): string =>
    `${match(ua, BROWSER_PATTERNS, 'Browser')} on ${match(ua, OS_PATTERNS, 'Device')}`;

export const deviceKind = (ua = navigator.userAgent): DeviceKind => {
    if (/iPhone|Android.*Mobile/.test(ua)) return 'phone';
    if (/iPad|Android/.test(ua)) return 'tablet';
    return 'computer';
};

export const deviceId = (): string => {
    const stored = readString(DEVICE_KEY);
    if (stored) return stored;
    const id = `web_${crypto.randomUUID?.() ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`}`;
    writeString(DEVICE_KEY, id);
    return id;
};

export const customDeviceName = (): string => readString(NAME_KEY) ?? '';

export const deviceName = (): string => customDeviceName() || defaultDeviceName();

export const setDeviceName = (name: string): void => {
    const value = name.trim().slice(0, NAME_MAX);
    writeString(NAME_KEY, value || null);
};

export const isConnectEnabled = (): boolean => readString(ENABLED_KEY) !== 'false';

export const setConnectEnabled = (on: boolean): void => writeString(ENABLED_KEY, on ? 'true' : 'false');
