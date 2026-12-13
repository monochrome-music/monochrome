import type { Unsubscribe } from '../types';

interface Emitter<Events extends Record<string, unknown[]>> {
    on<K extends keyof Events>(event: K, listener: (...args: Events[K]) => void): Unsubscribe;
    emit<K extends keyof Events>(event: K, ...args: Events[K]): void;
}

export const createEmitter = <Events extends Record<string, unknown[]>>(): Emitter<Events> => {
    const listeners: { [K in keyof Events]?: Set<(...args: Events[K]) => void> } = {};
    return {
        on(event, listener) {
            const set = (listeners[event] ??= new Set());
            set.add(listener);
            return () => set.delete(listener);
        },
        emit(event, ...args) {
            for (const listener of listeners[event] ?? []) listener(...args);
        },
    };
};
