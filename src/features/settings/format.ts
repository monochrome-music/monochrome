export const percent = (value: number): string => `${Math.round(value * 100)}%`;
export const wholePercent = (value: number): string => `${Math.round(value)}%`;
export const seconds = (value: number): string => `${value}s`;
export const multiplier = (value: number): string => `${value.toFixed(2)}x`;
export const decimal = (value: number): string => value.toFixed(1);
export const signedDecimal = (value: number): string => `${value > 0 ? '+' : ''}${value.toFixed(1)}`;
export const decibels = (value: number): string => `${signedDecimal(value)} dB`;
