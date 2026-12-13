import { create } from 'zustand';
import { getAuthToken } from '@/engine/accounts/config';
import { ConnectClient } from '@/engine/connect/client';
import {
    customDeviceName,
    deviceId,
    deviceKind,
    deviceName,
    isConnectEnabled,
    setConnectEnabled,
    setDeviceName,
} from '@/engine/connect/device';
import { createConnectPlayback } from '@/engine/connect/playback';
import type { ConnectAction, ConnectDevice, DeviceKind } from '@/engine/connect/types';
import { getPlayer } from '@/engine/playback/player';
import { decodeTrack } from '@/engine/storage/wire';
import type { Track } from '@/engine/types';
import { useAuth } from './auth';

interface RemotePlayback {
    track: Track | null;
    playing: boolean;
    duration: number;
}

interface ConnectStoreState {
    enabled: boolean;
    customName: string;
    selfId: string;
    selfKind: DeviceKind;
    connected: boolean;
    devices: readonly ConnectDevice[];
    active: string | null;
    remoteDevice: ConnectDevice | null;
    remote: RemotePlayback | null;
    setEnabled: (on: boolean) => void;
    rename: (name: string) => void;
    transfer: (to: string) => void;
    command: (action: ConnectAction) => void;
}

let client: ConnectClient | null = null;

const readClient = (current: ConnectClient) => {
    const remote = current.remote;
    return {
        connected: current.connected,
        devices: current.devices,
        active: current.active,
        remoteDevice: current.remoteDevice,
        remote: remote
            ? {
                  track: remote.track ? decodeTrack(remote.track) : null,
                  playing: remote.playing,
                  duration: remote.duration || remote.track?.duration || 0,
              }
            : null,
    };
};

export const useConnect = create<ConnectStoreState>()((set) => ({
    enabled: isConnectEnabled(),
    customName: customDeviceName(),
    selfId: deviceId(),
    selfKind: deviceKind(),
    connected: false,
    devices: [],
    active: null,
    remoteDevice: null,
    remote: null,
    setEnabled: (on) => {
        setConnectEnabled(on);
        set({ enabled: on });
        client?.setWanted(on && !!useAuth.getState().user);
    },
    rename: (name) => {
        setDeviceName(name);
        set({ customName: customDeviceName() });
        client?.rename();
    },
    transfer: (to) => client?.transfer(to),
    command: (action) => client?.remoteCommand(action),
}));

export const remotePosition = (): number => client?.remotePosition() ?? 0;

export const routeToRemote = (action: 'toggle' | 'next' | 'previous'): boolean => {
    if (!client?.remoteDevice) return false;
    client.remoteCommand(action);
    return true;
};

export const startConnect = (onMoved: (deviceName: string | null) => void): (() => void) => {
    const { selfId, selfKind } = useConnect.getState();
    const current = new ConnectClient({
        id: selfId,
        kind: selfKind,
        name: deviceName,
        token: getAuthToken,
        playback: createConnectPlayback(getPlayer()),
        onMoved,
    });
    client = current;
    const want = () => current.setWanted(!!useAuth.getState().user && useConnect.getState().enabled);
    const refresh = () => {
        if (document.visibilityState === 'visible') current.sync();
    };
    const offs = [
        current.subscribe(() => useConnect.setState(readClient(current))),
        useAuth.subscribe((state, previous) => {
            if (state.user?.id !== previous.user?.id) want();
        }),
    ];
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    want();
    return () => {
        offs.forEach((off) => off());
        window.removeEventListener('online', refresh);
        document.removeEventListener('visibilitychange', refresh);
        current.dispose();
        if (client === current) client = null;
        useConnect.setState(readClient(current));
    };
};
