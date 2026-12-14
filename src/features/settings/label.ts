import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { i18n } from '@/i18n';
import type { Label, Literal } from './types';

export const literal = (text: string): Literal => ({ text });

export const labelId = (label: Label): string => (typeof label === 'string' ? label : label.text);

export const translateLabel = (label: Label, lng?: string): string =>
    typeof label === 'string' ? i18n.t(label, lng ? { lng } : {}) : label.text;

export const useLabel = (): ((label: Label) => string) => {
    const { t } = useTranslation();
    return useCallback((label: Label) => (typeof label === 'string' ? t(label) : label.text), [t]);
};
