import { create } from 'zustand';

export const useEmailAuth = create<{ open: boolean }>()(() => ({ open: false }));

export const openEmailAuth = (): void => useEmailAuth.setState({ open: true });

export const closeEmailAuth = (): void => useEmailAuth.setState({ open: false });
