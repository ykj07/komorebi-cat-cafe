import Peer, { type DataConnection } from 'peerjs';
import type { ActionEmoteId, SkillId } from '../data/skills.ts';
import type { HotbarItemId, KnifeModelId, KnifeSkinId } from '../types.ts';

const SOCIAL_STORAGE_KEY = 'komorebi_social_v1';
const ROOM_PEER_PREFIX = 'komorebi-cat-cafe-room-v23-';

export const AVATAR_COLORS = [
  '#e87a4a',
  '#38b6ff',
  '#9c66ff',
  '#3ec97d',
  '#f2b632',
  '#ff5c8a',
];

export interface SocialProfile {
  playerId: string;
  nickname: string;
  avatarColor: string;
}

export interface FriendEntry {
  id: string;
  nickname: string;
  avatarColor: string;
  level: number;
  addedAt: number;
  lastGiftDate?: string;
  lastRoomCode?: string;
  isAi?: boolean;
}

export interface FriendRequest {
  id: string;
  nickname: string;
  avatarColor: string;
  level: number;
  ts: number;
}

export interface RemotePlayerState {
  id: string;
  nickname: string;
  avatarColor: string;
  level: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  jumpY: number;
  hotbar: HotbarItemId;
  knife: KnifeModelId;
  knifeSkin: KnifeSkinId;
  emote: ActionEmoteId | null;
  chatBubble?: string;
  chatBubbleUntil?: number;
  isHost?: boolean;
  isAi?: boolean;
  lastSeen: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  ts: number;
  system?: boolean;
}

export type RoomMode = 'offline' | 'hosting' | 'joined' | 'connecting';

export interface LocalPlayerSnapshot {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  jumpY: number;
  level: number;
  hotbar: HotbarItemId;
  knife: KnifeModelId;
  knifeSkin: KnifeSkinId;
  emote: ActionEmoteId | null;
}

type NetPacket =
  | { type: 'hello'; player: RemotePlayerState }
  | { type: 'state'; player: RemotePlayerState }
  | { type: 'roster'; players: RemotePlayerState[] }
  | { type: 'leave'; playerId: string }
  | { type: 'chat'; msg: ChatMessage }
  | { type: 'skill'; playerId: string; skillId: SkillId; x: number; y: number; z: number }
  | { type: 'friend_req'; from: FriendRequest; targetId: string }
  | { type: 'friend_accept'; from: FriendRequest; targetId: string }
  | { type: 'gift'; fromId: string; fromName: string; targetId: string; coins: number; hearts: number };

interface SavedSocialData {
  profile: SocialProfile;
  friends: FriendEntry[];
}

function randomCode(len: number): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export interface MultiplayerCallbacks {
  onToast: (msg: string) => void;
  onGiftReceived: (fromName: string, coins: number, hearts: number) => void;
  onRemoteSkill?: (playerId: string, skillId: SkillId, x: number, y: number, z: number) => void;
  onChange?: () => void;
}

export class MultiplayerManager {
  public profile: SocialProfile;
  public friends: FriendEntry[] = [];
  public incomingRequests: FriendRequest[] = [];
  public roomMode: RoomMode = 'offline';
  public roomCode = '';
  public statusText = '单人模式 · 可随时创建或加入好友房间';
  public remotePlayers = new Map<string, RemotePlayerState>();
  public chatMessages: ChatMessage[] = [];
  public aiCompanionsEnabled = false;

  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private guestConns = new Map<string, { conn: DataConnection; playerId: string | null }>();
  private callbacks: MultiplayerCallbacks;
  private syncTimer = 0;
  private aiChatTimer = 14;
  private aiElapsed = 0;
  private lastLocalSnap: LocalPlayerSnapshot | null = null;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    const loaded = this.loadSocialData();
    this.profile = loaded.profile;
    this.friends = loaded.friends;
  }

  private loadSocialData(): SavedSocialData {
    try {
      const raw = localStorage.getItem(SOCIAL_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SavedSocialData>;
        if (parsed.profile?.playerId) {
          return {
            profile: {
              playerId: parsed.profile.playerId,
              nickname: parsed.profile.nickname || `日光店长_${parsed.profile.playerId.slice(-4)}`,
              avatarColor: parsed.profile.avatarColor || AVATAR_COLORS[0],
            },
            friends: Array.isArray(parsed.friends) ? parsed.friends : [],
          };
        }
      }
    } catch {
      // Fallback to fresh profile
    }
    const id = `MK-${randomCode(4)}`;
    const fresh: SavedSocialData = {
      profile: {
        playerId: id,
        nickname: `日光店长_${id.slice(-4)}`,
        avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      },
      friends: [],
    };
    this.persistSocialData(fresh);
    return fresh;
  }

  private persistSocialData(data?: SavedSocialData): void {
    try {
      const payload: SavedSocialData = data ?? {
        profile: this.profile,
        friends: this.friends,
      };
      localStorage.setItem(SOCIAL_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors
    }
  }

  public updateProfile(nickname: string, avatarColor?: string): void {
    const clean = nickname.trim().slice(0, 14);
    if (clean) this.profile.nickname = clean;
    if (avatarColor && AVATAR_COLORS.includes(avatarColor)) {
      this.profile.avatarColor = avatarColor;
    }
    this.persistSocialData();
    this.emitChange();
  }

  public getInviteUrl(): string {
    const url = new URL(window.location.href);
    if (this.roomCode) {
      url.searchParams.set('room', this.roomCode);
    }
    return url.toString();
  }

  public getCoopBonusPct(): number {
    return Math.min(60, this.remotePlayers.size * 15);
  }

  public getOnlineCount(): number {
    return this.remotePlayers.size;
  }

  public checkAutoJoinFromUrl(): void {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room')?.trim().toUpperCase();
    if (code && /^[A-Z0-9]{4,8}$/.test(code)) {
      this.callbacks.onToast(`🌐 检测到好友邀请链接，正在加入房间 ${code}...`);
      this.joinRoom(code);
    }
  }

  /** Create a new WebRTC P2P room as Host */
  public createRoom(customCode?: string): void {
    this.leaveRoom(true);
    const code = (customCode?.trim().toUpperCase() || `MK${randomCode(4)}`).replace(/[^A-Z0-9]/g, '').slice(0, 8);
    this.roomCode = code;
    this.roomMode = 'connecting';
    this.statusText = `正在建立联机房间 ${code}...`;
    this.emitChange();

    const peerId = `${ROOM_PEER_PREFIX}${code}`;
    const peer = new Peer(peerId, {
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.roomMode = 'hosting';
      this.statusText = `已创建房间 ${code}（房主）· 等待好友加入`;
      this.pushSystemChat(`🏠 已创建联机房间 ${code}！复制邀请链接或房号即可与好友同游海岛。`);
      this.callbacks.onToast(`🌐 联机房间 ${code} 创建成功！`);
      this.emitChange();
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer) return;
      if (this.guestConns.size >= 7) {
        conn.close();
        return;
      }
      this.guestConns.set(conn.peer, { conn, playerId: null });
      conn.on('data', (raw) => {
        this.handlePacketFromGuest(conn, raw as NetPacket);
      });
      conn.on('close', () => {
        const entry = this.guestConns.get(conn.peer);
        this.guestConns.delete(conn.peer);
        if (entry?.playerId) {
          const left = this.remotePlayers.get(entry.playerId);
          this.remotePlayers.delete(entry.playerId);
          this.broadcastFromHost({ type: 'leave', playerId: entry.playerId });
          if (left) {
            this.pushSystemChat(`👋 ${left.nickname} 离开了房间`);
          }
          this.emitChange();
        }
      });
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      if (err.type === 'unavailable-id') {
        this.callbacks.onToast(`房号 ${code} 已被占用，正在为你换一个新房号...`);
        this.createRoom(`MK${randomCode(4)}`);
        return;
      }
      this.statusText = `联机信令连接受限（${err.type}），可开启 AI 旅伴体验或稍后重试`;
      this.roomMode = 'offline';
      this.roomCode = '';
      this.callbacks.onToast(`⚠️ 联机连接异常：${err.type}`);
      this.emitChange();
    });
  }

  /** Join an existing room by 6-char room code */
  public joinRoom(rawCode: string): void {
    const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!code || code.length < 4) {
      this.callbacks.onToast('请输入有效的联机房间号（4-8位字母数字）');
      return;
    }
    this.leaveRoom(true);
    this.roomCode = code;
    this.roomMode = 'connecting';
    this.statusText = `正在连接房间 ${code}...`;
    this.emitChange();

    const peer = new Peer({
      debug: 0,
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const conn = peer.connect(`${ROOM_PEER_PREFIX}${code}`, { reliable: true });
      this.hostConn = conn;

      const connectTimeout = window.setTimeout(() => {
        if (this.roomMode === 'connecting' && this.hostConn === conn) {
          this.statusText = `未找到房间 ${code}，请确认房主已开房`;
          this.roomMode = 'offline';
          this.roomCode = '';
          this.callbacks.onToast(`❌ 连接房间 ${code} 超时，请确认房号正确`);
          this.cleanupPeer();
          this.emitChange();
        }
      }, 9000);

      conn.on('open', () => {
        window.clearTimeout(connectTimeout);
        if (this.hostConn !== conn) return;
        this.roomMode = 'joined';
        this.statusText = `已加入房间 ${code} · 联机同步中`;
        this.pushSystemChat(`🚀 已成功加入房间 ${code}！`);
        this.callbacks.onToast(`🎉 已加入好友房间 ${code}！`);
        const me = this.buildLocalRemoteState();
        conn.send({ type: 'hello', player: me } satisfies NetPacket);
        this.emitChange();
      });

      conn.on('data', (raw) => {
        this.handlePacketFromHost(raw as NetPacket);
      });

      conn.on('close', () => {
        window.clearTimeout(connectTimeout);
        if (this.hostConn !== conn) return;
        this.pushSystemChat('🔌 与房主的连接已断开');
        this.callbacks.onToast('🔌 房间已关闭或连接已断开');
        this.leaveRoom(true);
      });
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      this.statusText = `加入房间失败（${err.type}）`;
      this.roomMode = 'offline';
      this.roomCode = '';
      this.callbacks.onToast(`❌ 加入房间失败：${err.type}`);
      this.cleanupPeer();
      this.emitChange();
    });
  }

  public leaveRoom(silent = false): void {
    const wasInRoom = this.roomMode !== 'offline';
    this.cleanupPeer();
    // Remove only real remote players; keep AI companions if user enabled them
    for (const [id, p] of this.remotePlayers) {
      if (!p.isAi) this.remotePlayers.delete(id);
    }
    this.roomMode = 'offline';
    this.roomCode = '';
    this.statusText = this.aiCompanionsEnabled
      ? 'AI 旅伴同游中 · 可随时创建或加入好友房间'
      : '单人模式 · 可随时创建或加入好友房间';
    if (wasInRoom && !silent) {
      this.pushSystemChat('🚪 已退出联机房间');
      this.callbacks.onToast('🚪 已退出联机房间');
    }
    this.emitChange();
  }

  private cleanupPeer(): void {
    try {
      this.hostConn?.close();
    } catch {
      // ignore
    }
    this.hostConn = null;
    for (const entry of this.guestConns.values()) {
      try {
        entry.conn.close();
      } catch {
        // ignore
      }
    }
    this.guestConns.clear();
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.peer = null;
  }

  private handlePacketFromGuest(conn: DataConnection, pkt: NetPacket): void {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.type === 'hello') {
      const entry = this.guestConns.get(conn.peer);
      if (entry) entry.playerId = pkt.player.id;
      const joined: RemotePlayerState = { ...pkt.player, lastSeen: performance.now(), isHost: false };
      this.remotePlayers.set(joined.id, joined);

      // Send current roster (host + all peers) to the newly joined guest
      const roster: RemotePlayerState[] = [
        { ...this.buildLocalRemoteState(), isHost: true },
        ...Array.from(this.remotePlayers.values()).filter((p) => p.id !== joined.id),
      ];
      conn.send({ type: 'roster', players: roster } satisfies NetPacket);

      // Announce newcomer to all other guests
      this.broadcastFromHost({ type: 'hello', player: joined }, conn.peer);
      this.pushSystemChat(`✨ ${joined.nickname} (Lv.${joined.level}) 加入了猫咖海岛！`);
      this.callbacks.onToast(`👋 ${joined.nickname} 加入了你的联机房间！`);
      this.emitChange();
    } else if (pkt.type === 'state') {
      const prev = this.remotePlayers.get(pkt.player.id);
      this.remotePlayers.set(pkt.player.id, {
        ...pkt.player,
        chatBubble: prev?.chatBubble,
        chatBubbleUntil: prev?.chatBubbleUntil,
        lastSeen: performance.now(),
      });
      this.broadcastFromHost(pkt, conn.peer);
    } else if (pkt.type === 'chat') {
      this.receiveChatMessage(pkt.msg);
      this.broadcastFromHost(pkt, conn.peer);
    } else if (pkt.type === 'skill') {
      this.callbacks.onRemoteSkill?.(pkt.playerId, pkt.skillId, pkt.x, pkt.y, pkt.z);
      this.broadcastFromHost(pkt, conn.peer);
    } else if (pkt.type === 'friend_req' || pkt.type === 'friend_accept' || pkt.type === 'gift') {
      this.handleTargetedSocialPacket(pkt);
      this.broadcastFromHost(pkt, conn.peer);
    }
  }

  private handlePacketFromHost(pkt: NetPacket): void {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.type === 'roster') {
      for (const p of pkt.players) {
        if (p.id === this.profile.playerId) continue;
        this.remotePlayers.set(p.id, { ...p, lastSeen: performance.now() });
      }
      this.emitChange();
    } else if (pkt.type === 'hello') {
      if (pkt.player.id === this.profile.playerId) return;
      this.remotePlayers.set(pkt.player.id, { ...pkt.player, lastSeen: performance.now() });
      this.pushSystemChat(`✨ ${pkt.player.nickname} 加入了房间`);
      this.emitChange();
    } else if (pkt.type === 'state') {
      if (pkt.player.id === this.profile.playerId) return;
      const prev = this.remotePlayers.get(pkt.player.id);
      this.remotePlayers.set(pkt.player.id, {
        ...pkt.player,
        chatBubble: prev?.chatBubble,
        chatBubbleUntil: prev?.chatBubbleUntil,
        lastSeen: performance.now(),
      });
    } else if (pkt.type === 'leave') {
      const left = this.remotePlayers.get(pkt.playerId);
      this.remotePlayers.delete(pkt.playerId);
      if (left) this.pushSystemChat(`👋 ${left.nickname} 离开了房间`);
      this.emitChange();
    } else if (pkt.type === 'chat') {
      this.receiveChatMessage(pkt.msg);
    } else if (pkt.type === 'skill') {
      if (pkt.playerId !== this.profile.playerId) {
        this.callbacks.onRemoteSkill?.(pkt.playerId, pkt.skillId, pkt.x, pkt.y, pkt.z);
      }
    } else if (pkt.type === 'friend_req' || pkt.type === 'friend_accept' || pkt.type === 'gift') {
      this.handleTargetedSocialPacket(pkt);
    }
  }

  private handleTargetedSocialPacket(
    pkt: Extract<NetPacket, { type: 'friend_req' | 'friend_accept' | 'gift' }>,
  ): void {
    if (pkt.targetId !== this.profile.playerId) return;
    if (pkt.type === 'friend_req') {
      if (this.friends.some((f) => f.id === pkt.from.id)) return;
      if (!this.incomingRequests.some((r) => r.id === pkt.from.id)) {
        this.incomingRequests.unshift(pkt.from);
        this.callbacks.onToast(`💌 ${pkt.from.nickname} 向你发送了好友申请！打开「联机好友」查看`);
        this.emitChange();
      }
    } else if (pkt.type === 'friend_accept') {
      this.upsertFriend({
        id: pkt.from.id,
        nickname: pkt.from.nickname,
        avatarColor: pkt.from.avatarColor,
        level: pkt.from.level,
        addedAt: Date.now(),
        lastRoomCode: this.roomCode || undefined,
      });
      this.callbacks.onToast(`🤝 ${pkt.from.nickname} 同意了你的好友申请！`);
      this.emitChange();
    } else if (pkt.type === 'gift') {
      this.callbacks.onGiftReceived(pkt.fromName, pkt.coins, pkt.hearts);
      this.pushSystemChat(`🎁 ${pkt.fromName} 赠送给你 ${pkt.coins} 金币与 ${pkt.hearts} 治愈心意！`);
      this.emitChange();
    }
  }

  private broadcastFromHost(pkt: NetPacket, excludePeer?: string): void {
    for (const [peerId, entry] of this.guestConns) {
      if (peerId === excludePeer) continue;
      if (entry.conn.open) {
        try {
          entry.conn.send(pkt);
        } catch {
          // ignore transient drop
        }
      }
    }
  }

  private sendPacket(pkt: NetPacket): void {
    if (this.roomMode === 'hosting') {
      this.broadcastFromHost(pkt);
    } else if (this.roomMode === 'joined' && this.hostConn?.open) {
      try {
        this.hostConn.send(pkt);
      } catch {
        // ignore
      }
    }
  }

  private buildLocalRemoteState(): RemotePlayerState {
    const s = this.lastLocalSnap;
    return {
      id: this.profile.playerId,
      nickname: this.profile.nickname,
      avatarColor: this.profile.avatarColor,
      level: s?.level ?? 1,
      x: s?.x ?? -0.8,
      y: s?.y ?? 0.18,
      z: s?.z ?? 0.6,
      yaw: s?.yaw ?? 0,
      speed: s?.speed ?? 0,
      jumpY: s?.jumpY ?? 0,
      hotbar: s?.hotbar ?? 'hand',
      knife: s?.knife ?? 'tactical',
      knifeSkin: s?.knifeSkin ?? 'steel',
      emote: s?.emote ?? null,
      isHost: this.roomMode === 'hosting',
      lastSeen: performance.now(),
    };
  }

  /** Broadcast active skill VFX to teammates */
  public broadcastSkill(skillId: SkillId, x: number, y: number, z: number): void {
    if (this.roomMode !== 'hosting' && this.roomMode !== 'joined') return;
    this.sendPacket({
      type: 'skill',
      playerId: this.profile.playerId,
      skillId,
      x,
      y,
      z,
    });
  }

  /** Send a room chat message (visible locally + to all connected peers + triggers 3D bubble) */
  public sendChat(rawText: string): void {
    const text = rawText.trim().slice(0, 80);
    if (!text) return;
    const msg: ChatMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: this.profile.playerId,
      senderName: this.profile.nickname,
      senderColor: this.profile.avatarColor,
      text,
      ts: Date.now(),
    };
    this.receiveChatMessage(msg);
    this.sendPacket({ type: 'chat', msg });

    // Playful AI companion reply if AI companions are active
    if (this.aiCompanionsEnabled) {
      window.setTimeout(() => {
        const aiList = Array.from(this.remotePlayers.values()).filter((p) => p.isAi);
        if (aiList.length === 0) return;
        const pick = aiList[Math.floor(Math.random() * aiList.length)];
        const replies = [
          '收到啦！我马上跑过来跟你汇合～ ✨',
          '走！一起出海去海盗岛开黄金宝箱！⚓',
          '你的新刀皮太帅了吧！借我看看转刀！⚔️',
          '先来猫咖喝杯手冲拿铁回回血 ☕',
          '刚才钓到一条大蓝鳍金枪鱼！🎣',
        ];
        const replyMsg: ChatMessage = {
          id: `${Date.now()}-ai`,
          senderId: pick.id,
          senderName: pick.nickname,
          senderColor: pick.avatarColor,
          text: replies[Math.floor(Math.random() * replies.length)],
          ts: Date.now(),
        };
        this.receiveChatMessage(replyMsg);
      }, 950);
    }
  }

  private receiveChatMessage(msg: ChatMessage): void {
    this.chatMessages.push(msg);
    if (this.chatMessages.length > 40) {
      this.chatMessages.shift();
    }
    const sender = this.remotePlayers.get(msg.senderId);
    if (sender) {
      sender.chatBubble = msg.text;
      sender.chatBubbleUntil = performance.now() + 5500;
    }
    this.emitChange();
  }

  private pushSystemChat(text: string): void {
    this.chatMessages.push({
      id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      senderId: 'system',
      senderName: '系统',
      senderColor: '#d98a4a',
      text,
      ts: Date.now(),
      system: true,
    });
    if (this.chatMessages.length > 40) this.chatMessages.shift();
  }

  // ==================== FRIENDS MODULE ====================

  public addFriendById(rawId: string, nickname?: string): boolean {
    const id = rawId.trim().toUpperCase();
    if (!id || id.length < 4) {
      this.callbacks.onToast('请输入有效的好友 ID（例如 MK-7X4K）');
      return false;
    }
    if (id === this.profile.playerId) {
      this.callbacks.onToast('不能添加自己为好友哦～');
      return false;
    }
    const remote = this.remotePlayers.get(id);
    if (this.friends.some((f) => f.id === id)) {
      this.callbacks.onToast('TA 已经在你的好友列表里啦！');
      return false;
    }
    const entry: FriendEntry = {
      id,
      nickname: nickname?.trim() || remote?.nickname || `旅伴_${id.slice(-4)}`,
      avatarColor: remote?.avatarColor || AVATAR_COLORS[id.charCodeAt(id.length - 1) % AVATAR_COLORS.length],
      level: remote?.level ?? 1,
      addedAt: Date.now(),
      lastRoomCode: remote && !remote.isAi ? this.roomCode || undefined : undefined,
      isAi: remote?.isAi,
    };
    this.upsertFriend(entry);

    // If this player is currently in our P2P room, send a real-time friend request packet too!
    if (remote && !remote.isAi) {
      this.sendPacket({
        type: 'friend_req',
        targetId: id,
        from: {
          id: this.profile.playerId,
          nickname: this.profile.nickname,
          avatarColor: this.profile.avatarColor,
          level: this.lastLocalSnap?.level ?? 1,
          ts: Date.now(),
        },
      });
      this.callbacks.onToast(`💌 已向 ${entry.nickname} 发送好友申请并加入好友列表！`);
    } else {
      this.callbacks.onToast(`🤝 已添加好友 ${entry.nickname} (${entry.id})！`);
    }
    this.emitChange();
    return true;
  }

  public acceptFriendRequest(reqId: string): void {
    const idx = this.incomingRequests.findIndex((r) => r.id === reqId);
    if (idx < 0) return;
    const req = this.incomingRequests.splice(idx, 1)[0];
    this.upsertFriend({
      id: req.id,
      nickname: req.nickname,
      avatarColor: req.avatarColor,
      level: req.level,
      addedAt: Date.now(),
      lastRoomCode: this.roomCode || undefined,
    });
    this.sendPacket({
      type: 'friend_accept',
      targetId: req.id,
      from: {
        id: this.profile.playerId,
        nickname: this.profile.nickname,
        avatarColor: this.profile.avatarColor,
        level: this.lastLocalSnap?.level ?? 1,
        ts: Date.now(),
      },
    });
    this.callbacks.onToast(`🤝 你和 ${req.nickname} 已成为好友！`);
    this.emitChange();
  }

  public declineFriendRequest(reqId: string): void {
    this.incomingRequests = this.incomingRequests.filter((r) => r.id !== reqId);
    this.emitChange();
  }

  public removeFriend(friendId: string): void {
    this.friends = this.friends.filter((f) => f.id !== friendId);
    this.persistSocialData();
    this.callbacks.onToast('已移除该好友');
    this.emitChange();
  }

  /** Send daily gift (+30 coins & +5 hearts mutual reward; live P2P delivery if in same room) */
  public sendDailyGift(friendId: string): { ok: boolean; coins: number; hearts: number } {
    const friend = this.friends.find((f) => f.id === friendId);
    if (!friend) return { ok: false, coins: 0, hearts: 0 };
    const today = todayKey();
    if (friend.lastGiftDate === today) {
      this.callbacks.onToast(`今天已经给 ${friend.nickname} 送过心意啦，明天再来～`);
      return { ok: false, coins: 0, hearts: 0 };
    }
    friend.lastGiftDate = today;
    this.persistSocialData();

    // Live P2P gift delivery if friend is in the current room
    if (this.remotePlayers.has(friendId) && !friend.isAi) {
      this.sendPacket({
        type: 'gift',
        fromId: this.profile.playerId,
        fromName: this.profile.nickname,
        targetId: friendId,
        coins: 50,
        hearts: 8,
      });
    }
    this.callbacks.onToast(`🎁 已向 ${friend.nickname} 赠送每日心意！回赠获得 +30 🪙 & +5 💖`);
    this.emitChange();
    return { ok: true, coins: 30, hearts: 5 };
  }

  public canGiftToday(friend: FriendEntry): boolean {
    return friend.lastGiftDate !== todayKey();
  }

  private upsertFriend(entry: FriendEntry): void {
    const existing = this.friends.find((f) => f.id === entry.id);
    if (existing) {
      Object.assign(existing, entry);
    } else {
      this.friends.unshift(entry);
    }
    this.persistSocialData();
  }

  // ==================== SOLO AI CO-OP COMPANIONS ====================

  public toggleAiCompanions(): boolean {
    this.aiCompanionsEnabled = !this.aiCompanionsEnabled;
    if (this.aiCompanionsEnabled) {
      const now = performance.now();
      this.remotePlayers.set('AI-SAKURA', {
        id: 'AI-SAKURA',
        nickname: '🌸 小樱店长',
        avatarColor: '#ff5c8a',
        level: 6,
        x: 3.4,
        y: 0.18,
        z: 5.2,
        yaw: -0.6,
        speed: 0,
        jumpY: 0,
        hotbar: 'knife',
        knife: 'katana',
        knifeSkin: 'kuronami',
        emote: 'wave',
        chatBubble: '嗨！我来帮你一起守护猫咖海岛啦～ 🌸',
        chatBubbleUntil: now + 6000,
        isAi: true,
        lastSeen: now,
      });
      this.remotePlayers.set('AI-CAPTAIN', {
        id: 'AI-CAPTAIN',
        nickname: '⚓ 阿海船长',
        avatarColor: '#38b6ff',
        level: 9,
        x: -4.2,
        y: 0.18,
        z: 6.5,
        yaw: 0.5,
        speed: 0,
        jumpY: 0,
        hotbar: 'knife',
        knife: 'greatsword',
        knifeSkin: 'champions_gold',
        emote: null,
        chatBubble: '随时可以出海去海盗岛寻宝！⚓',
        chatBubbleUntil: now + 6000,
        isAi: true,
        lastSeen: now,
      });
      this.pushSystemChat('🤖 AI 联机旅伴「🌸 小樱店长」与「⚓ 阿海船长」已加入海岛！');
      this.callbacks.onToast('🤝 2 位 AI 联机旅伴已降临猫咖广场，快去打招呼吧！');
    } else {
      this.remotePlayers.delete('AI-SAKURA');
      this.remotePlayers.delete('AI-CAPTAIN');
      this.pushSystemChat('🤖 AI 联机旅伴已暂离');
      this.callbacks.onToast('AI 旅伴已离开');
    }
    if (this.roomMode === 'offline') {
      this.statusText = this.aiCompanionsEnabled
        ? 'AI 旅伴同游中 · 可随时创建或加入好友房间'
        : '单人模式 · 可随时创建或加入好友房间';
    }
    this.emitChange();
    return this.aiCompanionsEnabled;
  }

  /** Per-frame tick: sends local player state at 15 Hz & animates AI companions */
  public update(dt: number, localSnap: LocalPlayerSnapshot): void {
    this.lastLocalSnap = localSnap;
    this.syncTimer += dt;
    if (this.syncTimer >= 0.066 && (this.roomMode === 'hosting' || this.roomMode === 'joined')) {
      this.syncTimer = 0;
      const statePkt: NetPacket = {
        type: 'state',
        player: this.buildLocalRemoteState(),
      };
      this.sendPacket(statePkt);
    }

    // Animate AI companions strolling naturally around the café plaza & beach
    if (this.aiCompanionsEnabled) {
      this.aiElapsed += dt;
      this.aiChatTimer -= dt;
      const sakura = this.remotePlayers.get('AI-SAKURA');
      if (sakura) {
        const ang = this.aiElapsed * 0.32;
        const tx = 2.6 + Math.cos(ang) * 4.4;
        const tz = 6.2 + Math.sin(ang * 0.85) * 3.4;
        const dx = tx - sakura.x;
        const dz = tz - sakura.z;
        sakura.x += dx * Math.min(1, dt * 2.2);
        sakura.z += dz * Math.min(1, dt * 2.2);
        sakura.yaw = Math.atan2(dx, dz);
        sakura.speed = Math.hypot(dx, dz) * 2.2;
        sakura.jumpY = Math.max(0, Math.sin(this.aiElapsed * 2.4) - 0.85) * 2.2;
        sakura.lastSeen = performance.now();
      }
      const captain = this.remotePlayers.get('AI-CAPTAIN');
      if (captain) {
        const ang = this.aiElapsed * 0.25 + 2.1;
        const tx = -3.8 + Math.cos(ang) * 5.2;
        const tz = 8.4 + Math.sin(ang * 0.9) * 3.8;
        const dx = tx - captain.x;
        const dz = tz - captain.z;
        captain.x += dx * Math.min(1, dt * 2.0);
        captain.z += dz * Math.min(1, dt * 2.0);
        captain.yaw = Math.atan2(dx, dz);
        captain.speed = Math.hypot(dx, dz) * 2.0;
        captain.lastSeen = performance.now();
      }

      if (this.aiChatTimer <= 0) {
        this.aiChatTimer = 22 + Math.random() * 14;
        const lines = [
          { id: 'AI-SAKURA', text: '今天猫咖的阳光真暖和呀～ ☀️' },
          { id: 'AI-CAPTAIN', text: '外海海盗王刷新了，要不要一起冲？⚔️' },
          { id: 'AI-SAKURA', text: '按 F 转刀检视超级帅！✨' },
        ];
        const pick = lines[Math.floor(Math.random() * lines.length)];
        const ai = this.remotePlayers.get(pick.id);
        if (ai) {
          this.receiveChatMessage({
            id: `ai-ambient-${Date.now()}`,
            senderId: ai.id,
            senderName: ai.nickname,
            senderColor: ai.avatarColor,
            text: pick.text,
            ts: Date.now(),
          });
        }
      }
    }
  }

  private emitChange(): void {
    this.callbacks.onChange?.();
  }
}
