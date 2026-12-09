import { syncManager } from './accounts/pocketbase.js';
import { removeModal } from './modal.js';
import { authManager } from './accounts/auth.js';
import { Player } from './player.js';
import { navigate } from './navigation.js';
import { getTrackArtists, escapeHtml } from './utils.js';
import { sanitizeHttpUrl } from './security.js';
import { audioContextManager } from './audio-context.js';
import { showNotification } from './notifications.js';
import { SVG_PAUSE } from './icons.js';
import { PartySocketClient } from './party-socket.js';

export const LISTENING_PARTIES_DISABLED_MESSAGE =
    'Listening parties are temporarily unavailable. Please try again later.';

export function areListeningPartiesDisabled() {
    const flags = window.__FEATURE_FLAGS__ || {};
    if (typeof flags.listeningParties === 'boolean') return !flags.listeningParties;
    if (typeof flags.listeningPartiesDisabled === 'boolean') return flags.listeningPartiesDisabled;
    return false;
}

const LISTENING_PARTIES_DISABLED = areListeningPartiesDisabled();

class Modal {
    static async show({ title, content, actions = [] }) {
        return new Promise((resolve) => {
            const modal = document.createElement('div');
            modal.className = 'modal active';
            modal.style.zIndex = '10000';
            modal.innerHTML = `
                <div class="modal-overlay"></div>
                <div class="modal-content" style="max-width: 450px; text-align: center; padding: 2.5rem;">
                    <h3 style="margin-bottom: 1rem; font-size: 1.5rem;">${title}</h3>
                    <div class="modal-body" style="margin-bottom: 2rem; color: var(--muted-foreground); line-height: 1.5;">${content}</div>
                    <div class="modal-actions" style="display: flex; flex-direction: column; gap: 0.75rem;">
                        ${actions
                            .map(
                                (a, i) => `
                            <button class="btn-${a.type || 'secondary'} modal-action-btn" data-index="${i}" style="width: 100%; padding: 0.8rem; font-weight: 600;">${a.label}</button>
                        `
                            )
                            .join('')}
                    </div>
                </div>
            `;
            document.body.appendChild(modal);

            const cleanup = (val) => {
                removeModal(modal);
                resolve(val);
            };

            modal.querySelectorAll('.modal-action-btn').forEach((btn) => {
                btn.onclick = () => {
                    const action = actions[btn.dataset.index];
                    if (action.callback) {
                        const result = action.callback(modal);
                        if (result !== false) cleanup(result ?? true);
                    } else {
                        cleanup(true);
                    }
                };
            });

            modal.querySelector('.modal-overlay').onclick = () => cleanup(false);
        });
    }

    static async alert(title, message) {
        return this.show({
            title,
            content: message,
            actions: [{ label: 'OK', type: 'primary' }],
        });
    }

    static async confirm(title, message, confirmLabel = 'Confirm', type = 'primary') {
        return this.show({
            title,
            content: message,
            actions: [
                { label: confirmLabel, type: type },
                { label: 'Cancel', type: 'secondary', callback: () => false },
            ],
        });
    }
}

export class ListeningPartyManager {
    constructor() {
        this.currentParty = null;
        this.isHost = false;
        this.memberId = null;
        this.members = [];
        this.messages = [];
        this.requests = [];
        this.unsubscribeFunctions = [];
        this.syncInterval = null;
        this.heartbeatInterval = null;
        this.isJoining = false;
        this.isLeaving = false;
        this.isInternalSync = false;
        this.originalSafePlay = null;
        this.originalPlayTrackFromQueue = null;
        this.maintenanceMode = false;
        this.maintenanceMessage = null;
        this.socket = null;
        this.socketUnsubscribe = null;
        this._suppressSocketClose = false;

        this.setupEventListeners();
    }

    setupEventListeners() {
        document.getElementById('create-party-btn')?.addEventListener('click', () => this.createParty());
        document.getElementById('leave-party-btn')?.addEventListener('click', () => this.leaveParty());
        document.getElementById('copy-party-link-btn')?.addEventListener('click', () => this.copyInviteLink());
        document.getElementById('party-chat-send-btn')?.addEventListener('click', () => this.sendChatMessage());
        const chatInput = document.getElementById('party-chat-input');
        chatInput?.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') this.sendChatMessage().catch(console.error);
        });
        chatInput?.addEventListener('input', () => this._pingTyping());
        chatInput?.addEventListener('blur', () => this._clearTyping());

        if (LISTENING_PARTIES_DISABLED) {
            this.maintenanceMode = true;
            this.maintenanceMessage = LISTENING_PARTIES_DISABLED_MESSAGE;
            const createBtn = document.getElementById('create-party-btn');
            const nameInput = document.getElementById('party-name-input');
            const hostControls = document.getElementById('parties-host-controls');
            const disabledNotice = document.getElementById('parties-disabled-notice');
            if (createBtn) {
                createBtn.textContent = 'Temporarily Disabled';
                createBtn.disabled = true;
                createBtn.style.opacity = '0.5';
                createBtn.style.cursor = 'not-allowed';
            }
            if (nameInput) {
                nameInput.disabled = true;
                nameInput.placeholder = 'Hosting temporarily unavailable';
            }
            if (hostControls) hostControls.style.display = 'none';
            if (disabledNotice) disabledNotice.style.display = 'block';
        }
    }

    async createParty() {
        if (this.maintenanceMode) {
            await Modal.alert('Under Maintenance', this.maintenanceMessage);
            return;
        }
        if (this.isCreating) return;
        const btn = document.getElementById('create-party-btn');
        const nameField = document.getElementById('party-name-input');
        this.isCreating = true;
        btn?.classList.add('is-loading');
        btn?.setAttribute('aria-busy', 'true');
        if (btn) btn.disabled = true;
        if (nameField) nameField.disabled = true;
        try {
            await this._createParty();
        } finally {
            this.isCreating = false;
            btn?.classList.remove('is-loading');
            btn?.removeAttribute('aria-busy');
            if (btn) btn.disabled = false;
            if (nameField) nameField.disabled = false;
        }
    }

    async _createParty() {
        const nameInput = document.getElementById('party-name-input');
        const user = authManager.user;

        let pbUser = null;
        if (user) {
            try {
                pbUser = await syncManager._getUserRecord(user.$id);
            } catch (_e) {
                pbUser = null;
            }
        }

        const ownerName = pbUser?.display_name?.trim() || pbUser?.username?.trim();
        const fallbackPartyName = ownerName ? `${ownerName}'s Party` : 'Listening Party';
        const name = nameInput.value.trim() || fallbackPartyName;
        const player = Player.instance;
        const currentTrack = player.currentTrack ? syncManager._minifyItem('track', player.currentTrack) : null;
        const hostToken = this._generateHostToken();
        const profile = await this.getMemberProfile(pbUser);

        try {
            this._connectSocket();
            const response = await this.socket.request('create', {
                name,
                hostToken,
                memberId: this._stableMemberId(),
                userId: user?.$id || null,
                profile,
                playback: {
                    current_track: currentTrack,
                    is_playing: player.currentTrack ? !player.activeElement.paused : false,
                    playback_time: player.activeElement.currentTime || 0,
                    playback_timestamp: Date.now(),
                    queue: player.queue?.map((t) => syncManager._minifyItem('track', t)) || [],
                },
            });
            this._applyPartySnapshot(response);
            this._rememberHostToken(response.party.id, hostToken);
            this._rememberGuestMember(response.party.id, response.memberId);
            this.isHost = true;
            navigate(`/party/${response.party.id}`);
        } catch (e) {
            console.error('Create error:', e);
            this._closeSocket();
            await Modal.alert('Error', 'Failed to create the party. Please try again.');
        }
    }

    async joinParty(partyId) {
        if (this.maintenanceMode) {
            await Modal.alert('Listening Parties Disabled', this.maintenanceMessage);
            navigate('/parties');
            return;
        }
        if (this.currentParty?.id === partyId) {
            this.renderPartyUI();
            await this.loadInitialData(partyId);
            return;
        }
        if (this.isJoining) return;
        this.isJoining = true;

        try {
            const user = authManager.user;
            const pbUser = user ? await syncManager._getUserRecord(user.$id).catch(() => null) : null;
            const existingMemberId = this._getGuestMemberId(partyId);
            const hasHostToken = !!this._getHostToken(partyId);

            let confirmed;
            if (existingMemberId) {
                confirmed = { profile: await this.getMemberProfile(pbUser) };
            } else {
                confirmed = await this.showJoinModal(user, pbUser);
                if (!confirmed) {
                    this.isJoining = false;
                    navigate('/parties');
                    return;
                }
            }

            const profile = confirmed.profile || (await this.getMemberProfile(pbUser));
            this._connectSocket();
            const response = await this.socket.request('join', {
                partyId,
                memberId: existingMemberId || this._stableMemberId(),
                hostToken: this._getHostToken(partyId),
                userId: user?.$id || null,
                profile,
            });
            this._applyPartySnapshot(response);
            this.isHost = response.isHost === true || hasHostToken;
            this.memberId = response.memberId;
            this._rememberGuestMember(partyId, response.memberId);

            this.startHeartbeat();
            this.renderPartyUI();
            await this.loadInitialData(partyId);

            if (!this.isHost) {
                this.lockControls();
                this.setupGuestSyncInterception();
                if (this.currentParty.current_track) {
                    await audioContextManager.resume();
                    await this.syncWithHost(this.currentParty);
                }
            }
        } catch (error) {
            console.error('Join error:', error);
            this._closeSocket();
            await Modal.alert('Error', 'Failed to join the party. It may have ended.');
            navigate('/parties');
        } finally {
            this.isJoining = false;
        }
    }

    _hasProfileName(pbUser) {
        return !!(pbUser?.display_name?.trim() || pbUser?.username?.trim());
    }

    _userProfileKey(userId) {
        return `party_user_profile_${userId}`;
    }

    _getStoredUserProfile(userId) {
        try {
            const raw = localStorage.getItem(this._userProfileKey(userId));
            return raw ? JSON.parse(raw) : null;
        } catch (_e) {
            return null;
        }
    }

    async _promptNickname({ title, body, cached }) {
        const defaultName = escapeHtml(cached || '');
        return new Promise((resolve, reject) => {
            Modal.show({
                title,
                content: `
                    <p style="margin-bottom: 1rem;">${body}</p>
                    <input type="text" id="guest-name-input" class="template-input" value="${defaultName}" placeholder="Your nickname" style="width: 100%; text-align: center;">
                `,
                actions: [
                    {
                        label: 'Join Party',
                        type: 'primary',
                        callback: (modal) => {
                            const name = modal.querySelector('#guest-name-input').value.trim() || 'Guest';
                            const profile = {
                                name,
                                avatar_url: `https://api.dicebear.com/9.x/identicon/svg?seed=${encodeURIComponent(name)}`,
                            };
                            return { profile };
                        },
                    },
                    { label: 'Cancel', type: 'secondary', callback: () => false },
                ],
            })
                .then(resolve)
                .catch(reject);
        });
    }

    async showJoinModal(user, pbUser = null) {
        if (user && this._hasProfileName(pbUser)) {
            const confirmed = await Modal.confirm(
                'Join Party',
                `You are about to join a listening party. Everyone in the party will see your profile. Are you ready to listen together?`,
                'Join Party'
            );
            return confirmed ? { profile: null } : false;
        }

        if (user) {
            const stored = this._getStoredUserProfile(user.$id);
            const result = await this._promptNickname({
                title: 'Pick a Nickname',
                body: "You don't have a profile yet. Pick a nickname so other people in the party can see who you are.",
                cached: stored?.name || '',
            });
            if (result && result.profile) {
                try {
                    localStorage.setItem(this._userProfileKey(user.$id), JSON.stringify(result.profile));
                } catch (_e) {}
            }
            return result;
        }

        const cached = localStorage.getItem('party_guest_profile');
        const cachedName = cached ? JSON.parse(cached).name : '';
        const result = await this._promptNickname({
            title: 'Join as Guest',
            body: 'Enter a nickname to join the party!',
            cached: cachedName,
        });
        if (result && result.profile) {
            try {
                localStorage.setItem('party_guest_profile', JSON.stringify(result.profile));
            } catch (_e) {}
        }
        return result;
    }

    setupGuestSyncInterception() {
        const player = Player.instance;
        if (!this.originalSafePlay) this.originalSafePlay = player.safePlay.bind(player);
        player.safePlay = async (el) => {
            if (this.currentParty && !this.isHost && !this.currentParty.is_playing) return false;
            return await this.originalSafePlay(el);
        };
    }

    _guestMemberKey(partyId) {
        return `party_guest_member_${partyId}`;
    }

    _hostTokenKey(partyId) {
        return `party_host_token_${partyId}`;
    }

    _getHostToken(partyId) {
        try {
            return localStorage.getItem(this._hostTokenKey(partyId)) || null;
        } catch (_e) {
            return null;
        }
    }

    _rememberHostToken(partyId, token) {
        try {
            localStorage.setItem(this._hostTokenKey(partyId), token);
        } catch (_e) {}
    }

    _forgetHostToken(partyId) {
        try {
            localStorage.removeItem(this._hostTokenKey(partyId));
        } catch (_e) {}
    }

    _generateHostToken() {
        const bytes = new Uint8Array(24);
        crypto.getRandomValues(bytes);
        return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    }

    _stableMemberId() {
        const user = authManager.user;
        const key = user ? `party_member_user_${user.$id}` : 'party_member_guest';
        let memberId = localStorage.getItem(key);
        if (!memberId) {
            memberId = `member_${crypto.randomUUID().replaceAll('-', '').slice(0, 18)}`;
            localStorage.setItem(key, memberId);
        }
        return memberId;
    }

    _connectSocket() {
        if (this.socket) return this.socket;
        this.socket = new PartySocketClient();
        this.socketUnsubscribe = this.socket.onMessage((message) => this._handleSocketMessage(message));
        return this.socket;
    }

    _closeSocket() {
        if (this.socketUnsubscribe) this.socketUnsubscribe();
        this.socketUnsubscribe = null;
        this.socket?.close();
        this.socket = null;
    }

    _applyPartySnapshot(snapshot) {
        if (!snapshot?.party) return;
        this.currentParty = snapshot.party;
        this.members = Array.isArray(snapshot.members) ? snapshot.members : this.members || [];
        this.messages = Array.isArray(snapshot.messages) ? snapshot.messages : this.messages || [];
        this.requests = Array.isArray(snapshot.requests) ? snapshot.requests : this.requests || [];
        if (snapshot.memberId) this.memberId = snapshot.memberId;
        if (typeof snapshot.isHost === 'boolean') this.isHost = snapshot.isHost;
    }

    async _handleSocketMessage(message) {
        if (!message || this.isLeaving) return;

        if (message.type === 'snapshot') {
            this._applyPartySnapshot(message);
            this.renderPartyUI();
            await this.loadInitialData(this.currentParty?.id);
            return;
        }

        if (message.type === 'party' && message.party) {
            this.currentParty = message.party;
            if (!this.isHost) await this.syncWithHost(message.party);
            this.updatePartyHeader();
            return;
        }

        if (message.type === 'members' && Array.isArray(message.members)) {
            this.members = message.members;
            this.renderMembers();
            this.renderTypingIndicator();
            this.updatePartyHeader();
            this.showPartyIndicator();
            return;
        }

        if (message.type === 'message' && message.message) {
            this.messages.push(message.message);
            this.messages = this.messages.slice(-100);
            this.addChatMessage(message.message);
            return;
        }

        if (message.type === 'requests' && Array.isArray(message.requests)) {
            this.requests = message.requests;
            this.renderRequests();
            return;
        }

        if (message.type === 'ended') {
            await Modal.alert('Party Ended', 'The host has ended the listening party.');
            await this.leaveParty(false);
        }
    }

    _getGuestMemberId(partyId) {
        try {
            return localStorage.getItem(this._guestMemberKey(partyId)) || null;
        } catch (_e) {
            return null;
        }
    }

    _rememberGuestMember(partyId, memberId) {
        try {
            localStorage.setItem(this._guestMemberKey(partyId), memberId);
        } catch (_e) {}
    }

    _forgetGuestMember(partyId) {
        try {
            localStorage.removeItem(this._guestMemberKey(partyId));
        } catch (_e) {}
    }

    async findExistingMember(partyId) {
        const cachedId = this._getGuestMemberId(partyId);
        return cachedId ? { id: cachedId } : null;
    }

    async getMemberProfile(pbUser = null) {
        if (this.memberId && Array.isArray(this.members)) {
            const me = this.members.find((m) => m.id === this.memberId);
            if (me?.name) return { name: me.name, avatar_url: me.avatar_url };
        }

        const user = authManager.user;
        if (user) {
            if (this._hasProfileName(pbUser)) {
                const name = pbUser.display_name?.trim() || pbUser.username?.trim();
                const avatar =
                    pbUser?.avatar_url || `https://api.dicebear.com/9.x/identicon/svg?seed=${encodeURIComponent(name)}`;
                return { name, avatar_url: avatar };
            }
            const stored = this._getStoredUserProfile(user.$id);
            if (stored?.name) return stored;
            return {
                name: 'Member',
                avatar_url: pbUser?.avatar_url || `https://api.dicebear.com/9.x/identicon/svg?seed=Member`,
            };
        }
        const cached = localStorage.getItem('party_guest_profile');
        return cached
            ? JSON.parse(cached)
            : { name: 'Guest', avatar_url: 'https://api.dicebear.com/9.x/identicon/svg?seed=Guest' };
    }

    setupSubscriptions(_partyId) {
        this.unsubscribeFunctions.forEach((unsub) => unsub());
        this.unsubscribeFunctions = [];
        this._connectSocket();
    }

    async loadInitialData(_partyId) {
        if (this.maintenanceMode) return;
        await this.loadMembers();
        await this.loadMessages();
        await this.loadRequests();
    }

    async loadMembers() {
        if (this.maintenanceMode || !this.currentParty) return;
        this.renderMembers();
        this.renderTypingIndicator();
        this.updatePartyHeader();
    }

    _pingTyping() {
        if (!this.memberId || !this.currentParty) return;
        const now = Date.now();
        const lastPing = this._lastTypingPing || 0;
        if (now - lastPing < 1500) return;
        this._lastTypingPing = now;
        this.socket?.send('typing', { typing_until: now + 3000 }).catch(() => {});
    }

    _clearTyping() {
        if (!this.memberId || !this.currentParty) return;
        if ((this._lastTypingPing || 0) === 0) return;
        this._lastTypingPing = 0;
        this.socket?.send('typing', { typing_until: 0 }).catch(() => {});
    }

    renderTypingIndicator() {
        const el = document.getElementById('party-typing-indicator');
        const textEl = el?.querySelector('.party-typing-text');
        if (!el || !textEl) return;

        const now = Date.now();
        const typing = (this.members || []).filter(
            (m) => m.id !== this.memberId && typeof m.typing_until === 'number' && m.typing_until > now
        );

        clearTimeout(this._typingExpireTimer);

        if (!typing.length) {
            el.hidden = true;
            textEl.textContent = '';
            return;
        }

        let text;
        if (typing.length === 1) text = `${typing[0].name} is typing…`;
        else if (typing.length === 2) text = `${typing[0].name} and ${typing[1].name} are typing…`;
        else text = `${typing[0].name} and ${typing.length - 1} others are typing…`;
        textEl.textContent = text;
        el.hidden = false;

        const earliestExpiry = Math.min(...typing.map((m) => m.typing_until));
        const delay = Math.max(50, earliestExpiry - now + 50);
        this._typingExpireTimer = setTimeout(() => this.renderTypingIndicator(), delay);
    }

    async loadMessages() {
        const container = document.getElementById('party-chat-messages');
        if (container) {
            container.innerHTML = '';
            this.messages.forEach((m) => this.addChatMessage(m));
        }
    }

    async loadRequests() {
        if (this.maintenanceMode || !this.currentParty) return;
        this.renderRequests();
    }

    renderPartyUI() {
        this.updatePartyHeader();
        this.renderMembers();
        this.renderRequests();
        this.showPartyIndicator();
        if (this.isHost) {
            this.unlockControls();
            this.setupHostPlayerSync();
        } else {
            this.lockControls();
            this.setupGuestPlayerInterferenceCheck();
        }
    }

    _hostName() {
        const hostMember = (this.members || []).find((m) => m.is_host);
        const hostRecord = this.currentParty?.expand?.host;
        return (
            hostMember?.name?.trim() || hostRecord?.display_name?.trim() || hostRecord?.username?.trim() || 'Unknown'
        );
    }

    updatePartyHeader() {
        const titleEl = document.getElementById('party-title');
        const countEl = document.getElementById('party-member-count');
        const metaEl = document.getElementById('party-meta');
        const count = (this.members || []).length;

        if (titleEl) titleEl.textContent = this.currentParty.name;
        if (countEl) countEl.textContent = count;
        if (metaEl) {
            metaEl.textContent = `Hosted by ${this._hostName()} · ${count} listening`;
        }

        const track = this.currentParty.current_track;
        const display = document.getElementById('party-current-track-display');
        const hero = document.getElementById('party-hero');
        if (!display) return;
        if (!track) {
            hero?.style.removeProperty('--party-cover');
            hero?.classList.remove('has-cover');
            display.innerHTML = `<div class="party-np party-np-empty"><div class="party-np-cover"></div><div class="party-np-info"><div class="party-np-title">Nothing playing</div><div class="party-np-artist">${this.isHost ? 'Play something to start the party' : 'Waiting for the host to play something'}</div></div></div>`;
            return;
        }
        const coverUrl = Player.instance.api.getCoverUrl(track.artwork || track.cover || track.album?.cover);
        if (hero) {
            hero.style.setProperty('--party-cover', `url("${String(coverUrl).replace(/["\\\n]/g, '')}")`);
            hero.classList.add('has-cover');
        }
        const playing = Boolean(this.currentParty.is_playing);
        display.innerHTML = `
            <div class="party-np${playing ? ' is-playing' : ''}">
                <img crossorigin="anonymous" referrerpolicy="no-referrer" src="${escapeHtml(coverUrl)}" class="party-np-cover" alt="">
                <div class="party-np-info">
                    <div class="party-np-label">${playing ? '<span class="party-eq" aria-hidden="true"><i></i><i></i><i></i></span>Now playing' : `${SVG_PAUSE(12)} Paused`}</div>
                    <div class="party-np-title">${escapeHtml(track.title || '')}</div>
                    <div class="party-np-artist">${escapeHtml(getTrackArtists(track) || '')}</div>
                </div>
            </div>
        `;
    }

    renderMembers() {
        const list = document.getElementById('party-members-list');
        if (!list) return;
        const members = [...(this.members || [])].sort((a, b) => Number(!!b.is_host) - Number(!!a.is_host));
        list.innerHTML = members
            .map((m) => {
                const name = escapeHtml(m.name || 'Guest');
                const tag = m.is_host
                    ? '<span class="party-tag">Host</span>'
                    : m.id === this.memberId
                      ? '<span class="party-tag muted">You</span>'
                      : '';
                return `<div class="party-member"><img crossorigin="anonymous" referrerpolicy="no-referrer" src="${escapeHtml(m.avatar_url || '')}" alt="" class="party-avatar"><span class="party-member-name">${name}</span>${tag}</div>`;
            })
            .join('');
    }

    renderRequests() {
        const list = document.getElementById('party-requests-list');
        if (!list) return;
        if (this.requests.length === 0) {
            list.innerHTML = `<div class="party-empty">No requests yet. Right-click a song and choose Request.</div>`;
            return;
        }

        const api = Player.instance.api;
        list.innerHTML = this.requests
            .map((r) => {
                try {
                    const artists = escapeHtml(getTrackArtists(r.track) || '');
                    const coverUrl = escapeHtml(
                        api.getCoverUrl(r.track.artwork || r.track.cover || r.track.album?.cover)
                    );
                    return `<div class="party-request">
                    <img crossorigin="anonymous" referrerpolicy="no-referrer" src="${coverUrl}" alt="" class="party-request-cover">
                    <div class="party-request-info">
                        <div class="party-request-title">${escapeHtml(r.track.title || 'Unknown title')}</div>
                        <div class="party-request-sub">${artists} · ${escapeHtml(r.requested_by || 'Member')}</div>
                    </div>
                    ${this.isHost ? `<button class="party-action add-request-btn" data-req-id="${escapeHtml(String(r.id))}">Queue</button>` : ''}
                </div>`;
                } catch (_e) {
                    return '';
                }
            })
            .join('');

        if (this.isHost) {
            list.querySelectorAll('.add-request-btn').forEach((btn) =>
                btn.addEventListener('click', async (e) => {
                    const reqId = e.currentTarget.dataset.reqId;
                    const req = this.requests.find((r) => String(r.id) === reqId);
                    if (req) {
                        Player.instance.addToQueue(req.track);
                        showNotification(`Added "${req.track.title}" to queue`);
                        await this.socket?.send('request:remove', { requestId: req.id });
                    }
                })
            );
        }
    }

    addChatMessage(msg) {
        const container = document.getElementById('party-chat-messages');
        if (!container) return;
        const div = document.createElement('div');
        div.className = 'chat-msg';

        const bubble = document.createElement('div');
        bubble.className = 'chat-msg-bubble';

        const rawContent = String(msg?.content ?? '');
        const urlRegex = /(https?:\/\/[^\s]+)/g;
        let lastIndex = 0;
        let match;

        while ((match = urlRegex.exec(rawContent)) !== null) {
            if (match.index > lastIndex) {
                bubble.appendChild(document.createTextNode(rawContent.slice(lastIndex, match.index)));
            }
            const candidateUrl = match[0];
            const safeUrl = sanitizeHttpUrl(candidateUrl);
            if (!safeUrl) {
                bubble.appendChild(document.createTextNode(candidateUrl));
                lastIndex = urlRegex.lastIndex;
                continue;
            }

            const link = document.createElement('a');
            link.href = safeUrl;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.className = 'chat-link';
            link.textContent = candidateUrl;

            const ytMatch = safeUrl.match(
                /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/i
            );

            if (/\.(jpeg|jpg|gif|png|webp|avif)(\?.*)?$/i.test(safeUrl)) {
                bubble.appendChild(link);
                const img = document.createElement('img');
                img.crossOrigin = 'anonymous';
                img.referrerPolicy = 'no-referrer';
                img.src = safeUrl;
                img.alt = 'Shared chat image';
                img.style.cssText = 'max-width: 100%; border-radius: 8px; margin-top: 8px; display: block; cursor: pointer';
                img.addEventListener('click', () => window.open(safeUrl, '_blank', 'noopener,noreferrer'));
                bubble.appendChild(img);
            } else if (ytMatch) {
                bubble.appendChild(link);
                const iframe = document.createElement('iframe');
                iframe.style.cssText =
                    'width: 100%; aspect-ratio: 16/9; border-radius: 8px; margin-top: 8px; border: none';
                iframe.src = `https://www.youtube.com/embed/${ytMatch[1]}`;
                iframe.allowFullscreen = true;
                iframe.referrerPolicy = 'strict-origin-when-cross-origin';
                bubble.appendChild(iframe);
            } else if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(safeUrl)) {
                bubble.appendChild(link);
                const video = document.createElement('video');
                video.controls = true;
                video.style.cssText = 'max-width: 100%; border-radius: 8px; margin-top: 8px; display: block';
                const sourceEl = document.createElement('source');
                sourceEl.src = safeUrl;
                video.appendChild(sourceEl);
                bubble.appendChild(video);
            } else {
                link.style.color = 'var(--primary)';
                link.style.textDecoration = 'underline';
                bubble.appendChild(link);
            }

            lastIndex = urlRegex.lastIndex;
        }

        if (lastIndex < rawContent.length) {
            bubble.appendChild(document.createTextNode(rawContent.slice(lastIndex)));
        }

        const senderKey = msg.member_id ?? msg.sender_id ?? msg.sender_name;
        const me = (this.members || []).find((m) => m.id === this.memberId);
        const mine =
            (msg.member_id ?? msg.sender_id) != null
                ? (msg.member_id ?? msg.sender_id) === this.memberId
                : Boolean(me?.name) && msg.sender_name === me.name;
        const last = container.lastElementChild;
        const grouped = last?.dataset.sender === String(senderKey);
        div.dataset.sender = String(senderKey);
        div.classList.toggle('mine', mine);
        div.classList.toggle('grouped', grouped);

        if (!grouped && !mine) {
            const nameEl = document.createElement('div');
            nameEl.className = 'chat-msg-name';
            nameEl.textContent = msg.sender_name || 'Guest';
            div.appendChild(nameEl);
        }
        div.appendChild(bubble);

        const nearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 80;
        container.appendChild(div);
        if (nearBottom || mine) container.scrollTop = container.scrollHeight;
    }

    async sendChatMessage() {
        if (this.maintenanceMode) {
            await Modal.alert('Listening Parties Disabled', this.maintenanceMessage);
            return;
        }
        const input = document.getElementById('party-chat-input');
        if (!input || !input.value.trim()) return;
        const content = input.value.trim();
        input.value = '';
        this._clearTyping();
        try {
            await this.socket?.send('chat', { content });
        } catch (_e) {}
    }

    async requestSong(track) {
        if (this.maintenanceMode) {
            showNotification('Listening parties are temporarily unavailable');
            return;
        }
        if (!this.currentParty) return;
        try {
            const minifiedTrack = syncManager._minifyItem('track', track);
            await this.socket?.send('request', { track: minifiedTrack });
            showNotification(`Requested "${track.title}"`);
        } catch (e) {
            console.error('Request error:', e);
        }
    }

    async syncWithHost(party) {
        if (this.isInternalSync) return;
        this.isInternalSync = true;
        try {
            const player = Player.instance;
            const el = player.activeElement;
            if (!party.current_track) {
                if (player.currentTrack) el.pause();
                return;
            }

            const currentId = String(player.currentTrack?.id || '');
            const targetId = String(party.current_track.id || '');

            if (currentId !== targetId) {
                const cleanedTrack = { ...party.current_track };
                if (!cleanedTrack.isTracker) {
                    delete cleanedTrack.audioUrl;
                    delete cleanedTrack.streamUrl;
                    delete cleanedTrack.remoteUrl;
                }
                player.setQueue([cleanedTrack], 0);
                await player.playTrackFromQueue(party.playback_time);
                if (!party.is_playing) el.pause();
                return;
            }

            if (party.is_playing) {
                if (el.paused) {
                    const _success = await player.safePlay(el);
                }
                const latency = (Date.now() - party.playback_timestamp) / 1000;
                const targetTime = party.is_playing ? party.playback_time + latency : party.playback_time;
                if (Math.abs(el.currentTime - targetTime) > 1.2) el.currentTime = targetTime;
            } else {
                if (!el.paused) el.pause();
                if (Math.abs(el.currentTime - party.playback_time) > 0.5) el.currentTime = party.playback_time;
            }
        } catch (e) {
            console.error('Sync error:', e);
        } finally {
            this.isInternalSync = false;
        }
    }

    lockControls() {
        const selectors = [
            '.play-pause-btn',
            '#next-btn',
            '#prev-btn',
            '#shuffle-btn',
            '#repeat-btn',
            '#progress-bar',
            '#fs-play-pause-btn',
            '#fs-next-btn',
            '#fs-prev-btn',
            '#fs-shuffle-btn',
            '#fs-repeat-btn',
            '#fs-progress-bar',
        ];
        selectors.forEach((s) =>
            document.querySelectorAll(s).forEach((el) => {
                el.style.opacity = '0.5';
                el.style.pointerEvents = 'none';
            })
        );
    }

    unlockControls() {
        const selectors = [
            '.play-pause-btn',
            '#next-btn',
            '#prev-btn',
            '#shuffle-btn',
            '#repeat-btn',
            '#progress-bar',
            '#fs-play-pause-btn',
            '#fs-next-btn',
            '#fs-prev-btn',
            '#fs-shuffle-btn',
            '#fs-repeat-btn',
            '#fs-progress-bar',
        ];
        selectors.forEach((s) =>
            document.querySelectorAll(s).forEach((el) => {
                el.style.opacity = '1';
                el.style.pointerEvents = 'auto';
            })
        );
    }

    setupHostPlayerSync() {
        const player = Player.instance;
        const updateParty = async () => {
            if (!this.currentParty || !this.isHost || this.isInternalSync) return;
            const el = player.activeElement;
            const sharedTrack = player.currentTrack ? syncManager._minifyItem('track', player.currentTrack) : null;
            try {
                await this.socket?.send('playback', {
                    current_track: sharedTrack,
                    is_playing: !el.paused,
                    playback_time: el.currentTime,
                    playback_timestamp: Date.now(),
                    queue: player.queue?.map((t) => syncManager._minifyItem('track', t)) || [],
                });
            } catch (_e) {}
        };
        ['play', 'pause', 'seeked'].forEach((ev) => {
            player.audio.addEventListener(ev, updateParty);
            if (player.video) player.video.addEventListener(ev, updateParty);
        });
        if (!this.originalPlayTrackFromQueue) this.originalPlayTrackFromQueue = player.playTrackFromQueue.bind(player);
        const originalPlayTrackFromQueue = this.originalPlayTrackFromQueue;
        player.playTrackFromQueue = async (...args) => {
            const result = await originalPlayTrackFromQueue(...args);
            if (!this.isInternalSync) await updateParty();
            return result;
        };
        this.syncInterval = setInterval(updateParty, 2000);
    }

    setupGuestPlayerInterferenceCheck() {
        const player = Player.instance;
        if (!this.originalPlayTrackFromQueue) this.originalPlayTrackFromQueue = player.playTrackFromQueue.bind(player);
        const originalPlayTrackFromQueue = this.originalPlayTrackFromQueue;
        player.playTrackFromQueue = async (...args) => {
            if (this.currentParty && !this.isHost && !this.isInternalSync) {
                const leave = await Modal.confirm(
                    'Leave Party?',
                    'Playing a song will cause you to leave the listening party. Are you sure?',
                    'Leave and Play',
                    'danger'
                );
                if (!leave) return;
                await this.leaveParty();
            }
            return await originalPlayTrackFromQueue(...args);
        };
    }

    startHeartbeat() {
        this.heartbeatInterval = setInterval(async () => {
            if (!this.memberId) return;
            try {
                await this.socket?.send('heartbeat');
            } catch (_e) {}
        }, 30000);
    }

    async leaveParty(shouldCleanup = true) {
        if (this.isLeaving) return;
        this.isLeaving = true;

        const partyIdForCleanup = this.currentParty?.id;

        try {
            if (this.isHost && shouldCleanup) {
                const end = await Modal.confirm(
                    'End Party?',
                    'Leaving will end the party for everyone. Are you sure?',
                    'End Party',
                    'danger'
                );
                if (!end) {
                    this.isLeaving = false;
                    return;
                }
                await this.socket?.send('leave', { end: true }).catch(() => {});
            } else if (this.memberId) {
                await this.socket?.send('leave', { end: false }).catch(() => {});
            }
        } finally {
            this.restorePlayerMethods();
            this.unlockControls();
            this.unsubscribeFunctions.forEach((unsub) => unsub());
            this.unsubscribeFunctions = [];
            clearInterval(this.syncInterval);
            clearInterval(this.heartbeatInterval);
            clearTimeout(this._typingExpireTimer);
            this._typingExpireTimer = null;
            this._lastTypingPing = 0;
            const typingEl = document.getElementById('party-typing-indicator');
            if (typingEl) typingEl.hidden = true;
            if (partyIdForCleanup) {
                this._forgetGuestMember(partyIdForCleanup);
                this._forgetHostToken(partyIdForCleanup);
            }
            this._closeSocket();
            this.currentParty = null;
            this.isHost = false;
            this.memberId = null;
            this.hidePartyIndicator();
            this.isLeaving = false;
            navigate('/parties');
        }
    }

    restorePlayerMethods() {
        const player = Player.instance;
        if (this.originalSafePlay) {
            player.safePlay = this.originalSafePlay;
            this.originalSafePlay = null;
        }
        if (this.originalPlayTrackFromQueue) {
            player.playTrackFromQueue = this.originalPlayTrackFromQueue;
            this.originalPlayTrackFromQueue = null;
        }
    }

    copyInviteLink() {
        if (!this.currentParty) return;
        navigator.clipboard.writeText(`${window.location.origin}/party/${this.currentParty.id}`).catch(console.error);
        showNotification('Invite link copied!');
    }

    showPartyIndicator() {
        const btn = document.getElementById('now-playing-party-btn');
        if (!btn || !this.currentParty) return;
        btn.style.display = '';
        const name = this.currentParty.name || 'Listening Party';
        const count = this.members.length;
        const tooltip = `${name} (${count} listener${count === 1 ? '' : 's'})`;
        btn.dataset.tooltip = tooltip;
        btn.setAttribute('aria-label', `Open listening party: ${tooltip}`);
        if (!btn.dataset.partyHandlerBound) {
            btn.addEventListener('click', () => {
                if (this.currentParty) navigate(`/party/${this.currentParty.id}`);
            });
            btn.dataset.partyHandlerBound = '1';
        }
    }

    hidePartyIndicator() {
        const btn = document.getElementById('now-playing-party-btn');
        if (!btn) return;
        btn.style.display = 'none';
        btn.removeAttribute('data-tooltip');
        btn.setAttribute('aria-label', 'Open listening party');
    }
}

export const partyManager = new ListeningPartyManager();
