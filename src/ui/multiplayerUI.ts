import {
  AVATAR_COLORS,
  type MultiplayerManager,
} from '../multiplayer/multiplayerManager.ts';

type MpTab = 'room' | 'friends' | 'chat';

export interface MultiplayerUICallbacks {
  onTeleportTo: (playerId: string) => void;
  onDailyGiftClaimed: (coins: number, hearts: number) => void;
  onToast: (msg: string) => void;
}

const QUICK_CHATS = [
  '👋 大家好！一起玩呀',
  '☕ 来猫咖喝杯手冲拿铁',
  '🎣 走！出海钓传说大鱼',
  '⚔️ 集合讨伐海盗王！',
  '✨ 看我新换的精雕刀皮',
];

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export class MultiplayerUI {
  private mp: MultiplayerManager;
  private callbacks: MultiplayerUICallbacks;
  private modal: HTMLElement | null;
  private body: HTMLElement | null;
  private openBtn: HTMLButtonElement | null;
  private closeBtn: HTMLButtonElement | null;
  private onlineBadge: HTMLElement | null;
  private miniChat: HTMLElement | null;
  private activeTab: MpTab = 'room';
  private isOpen = false;

  constructor(mp: MultiplayerManager, callbacks: MultiplayerUICallbacks) {
    this.mp = mp;
    this.callbacks = callbacks;
    this.modal = document.getElementById('mp-modal');
    this.body = document.getElementById('mp-modal-body');
    this.openBtn = document.getElementById('btn-mp-open') as HTMLButtonElement | null;
    this.closeBtn = document.getElementById('btn-mp-close') as HTMLButtonElement | null;
    this.onlineBadge = document.getElementById('mp-online-badge');
    this.miniChat = document.getElementById('mp-mini-chat');

    this.bindStaticEvents();
    this.render();
  }

  private bindStaticEvents(): void {
    this.openBtn?.addEventListener('click', () => this.open());
    this.closeBtn?.addEventListener('click', () => this.close());
    this.modal?.addEventListener('click', (e) => {
      if (e.target === this.modal) this.close();
    });
    this.modal?.querySelectorAll<HTMLButtonElement>('[data-mp-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.mpTab as MpTab | undefined;
        if (tab) {
          this.activeTab = tab;
          this.render();
        }
      });
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) {
        this.close();
      }
    });
  }

  public open(tab?: MpTab): void {
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    if (this.modal) this.modal.hidden = false;
    this.render();
  }

  public close(): void {
    this.isOpen = false;
    if (this.modal) this.modal.hidden = true;
  }

  public isModalOpen(): boolean {
    return this.isOpen;
  }

  public render(): void {
    // Update topbar live badge
    const online = this.mp.getOnlineCount();
    const reqs = this.mp.incomingRequests.length;
    if (this.onlineBadge) {
      if (reqs > 0) {
        this.onlineBadge.textContent = `+${reqs}`;
        this.onlineBadge.hidden = false;
      } else if (online > 0 || this.mp.roomMode === 'hosting' || this.mp.roomMode === 'joined') {
        this.onlineBadge.textContent = `${online + 1}人`;
        this.onlineBadge.hidden = false;
      } else {
        this.onlineBadge.hidden = true;
      }
    }

    // Update floating mini chat ticker when teammates or messages exist
    if (this.miniChat) {
      const recent = this.mp.chatMessages.slice(-3);
      if (recent.length > 0 && (online > 0 || this.mp.roomMode !== 'offline')) {
        this.miniChat.hidden = false;
        this.miniChat.innerHTML = recent
          .map(
            (m) =>
              `<div class="mp-mini-line ${m.system ? 'is-sys' : ''}">` +
              `<strong style="color:${escapeHtml(m.senderColor)}">${escapeHtml(m.senderName)}：</strong>` +
              `<span>${escapeHtml(m.text)}</span></div>`,
          )
          .join('');
      } else {
        this.miniChat.hidden = true;
      }
    }

    if (!this.isOpen || !this.body || !this.modal) return;

    // Update tab active styles & request count badge
    this.modal.querySelectorAll<HTMLButtonElement>('[data-mp-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.mpTab === this.activeTab);
    });
    const reqBadge = document.getElementById('mp-friend-req-badge');
    if (reqBadge) {
      reqBadge.textContent = String(reqs);
      reqBadge.hidden = reqs === 0;
    }

    if (this.activeTab === 'room') {
      this.renderRoomTab();
    } else if (this.activeTab === 'friends') {
      this.renderFriendsTab();
    } else {
      this.renderChatTab();
    }
  }

  private renderRoomTab(): void {
    if (!this.body) return;
    const { profile, roomMode, roomCode, statusText, aiCompanionsEnabled } = this.mp;
    const teammates = Array.from(this.mp.remotePlayers.values());
    const coopPct = this.mp.getCoopBonusPct();

    const colorDots = AVATAR_COLORS.map(
      (c) =>
        `<button type="button" class="mp-color-dot ${profile.avatarColor === c ? 'is-active' : ''}" ` +
        `data-mp-color="${c}" style="background:${c}" title="切换名片主题色"></button>`,
    ).join('');

    const inRealRoom = roomMode === 'hosting' || roomMode === 'joined';

    const roomControlHtml = inRealRoom
      ? `
        <div class="mp-room-active-card">
          <div class="mp-room-code-row">
            <div>
              <span class="mp-label-muted">${roomMode === 'hosting' ? '👑 你是房主 · 联机房间号' : '🚀 已加入好友房间'}</span>
              <div class="mp-room-code-big">${escapeHtml(roomCode)}</div>
            </div>
            <div class="mp-room-btn-group">
              <button type="button" class="mp-btn mp-btn-primary" id="mp-copy-invite">🔗 复制邀请链接</button>
              <button type="button" class="mp-btn mp-btn-danger" id="mp-leave-room">🚪 退出房间</button>
            </div>
          </div>
          <div class="mp-coop-banner">
            ✨ 好友打开邀请链接或输入房号 <strong>${escapeHtml(roomCode)}</strong> 即可直连海岛！当前协作加成：<strong>+${coopPct}% 金币/经验</strong>
          </div>
        </div>
      `
      : `
        <div class="mp-room-setup-grid">
          <div class="mp-action-card">
            <h4>🏠 创建联机房间</h4>
            <p>生成专属 6 位房间号与直达邀请链接，支持最多 8 位好友实时同游猫咖海岛。</p>
            <button type="button" class="mp-btn mp-btn-primary" id="mp-create-room" ${roomMode === 'connecting' ? 'disabled' : ''}>
              ${roomMode === 'connecting' ? '⏳ 正在连接信令...' : '✨ 立即创建房间'}
            </button>
          </div>
          <div class="mp-action-card">
            <h4>🚀 加入好友房间</h4>
            <p>输入好友发来的房间号，立即通过 WebRTC 实时同步进入同一座海岛。</p>
            <div class="mp-inline-form">
              <input type="text" id="mp-join-code-input" class="mp-input" placeholder="输入房号如 MK8829" maxlength="8" />
              <button type="button" class="mp-btn mp-btn-accent" id="mp-join-room" ${roomMode === 'connecting' ? 'disabled' : ''}>加入</button>
            </div>
          </div>
        </div>
      `;

    const rosterHtml =
      teammates.length === 0
        ? `<div class="mp-empty-box">目前还没有队友在岛上～ 你可以把邀请链接发给好友，或点击下方一键召唤 AI 联机旅伴抢先体验！</div>`
        : teammates
            .map((p) => {
              const isFriend = this.mp.friends.some((f) => f.id === p.id);
              return `
                <div class="mp-member-row">
                  <div class="mp-avatar-badge" style="background:${escapeHtml(p.avatarColor)}">${escapeHtml(p.nickname.slice(0, 1))}</div>
                  <div class="mp-member-info">
                    <div class="mp-member-name">
                      <strong>${escapeHtml(p.nickname)}</strong>
                      <span class="mp-pill-lv">Lv.${p.level}</span>
                      ${p.isHost ? '<span class="mp-pill-tag">👑 房主</span>' : ''}
                      ${p.isAi ? '<span class="mp-pill-tag is-ai">🤖 AI旅伴</span>' : '<span class="mp-pill-tag is-live">🟢 实时在线</span>'}
                    </div>
                    <div class="mp-member-sub">ID: ${escapeHtml(p.id)} · 坐标 (${Math.round(p.x)}, ${Math.round(p.z)})</div>
                  </div>
                  <div class="mp-member-actions">
                    <button type="button" class="mp-btn mp-btn-sm" data-mp-tp="${escapeHtml(p.id)}">📍 传送</button>
                    ${
                      isFriend
                        ? `<span class="mp-friend-tag">✅ 已是好友</span>`
                        : `<button type="button" class="mp-btn mp-btn-sm mp-btn-accent" data-mp-add-peer="${escapeHtml(p.id)}">+ 加好友</button>`
                    }
                  </div>
                </div>
              `;
            })
            .join('');

    this.body.innerHTML = `
      <div class="mp-profile-bar">
        <div class="mp-avatar-badge is-lg" style="background:${escapeHtml(profile.avatarColor)}">${escapeHtml(profile.nickname.slice(0, 1))}</div>
        <div class="mp-profile-fields">
          <div class="mp-inline-form">
            <input type="text" id="mp-nickname-input" class="mp-input" value="${escapeHtml(profile.nickname)}" maxlength="14" placeholder="输入你的昵称" />
            <button type="button" class="mp-btn mp-btn-sm" id="mp-save-profile">保存昵称</button>
          </div>
          <div class="mp-profile-meta">
            <span>我的好友 ID：<strong>${escapeHtml(profile.playerId)}</strong></span>
            <button type="button" class="mp-link-btn" id="mp-copy-id">📋 复制 ID</button>
            <span class="mp-color-row">${colorDots}</span>
          </div>
        </div>
      </div>

      <div class="mp-status-strip">
        <span>📡 ${escapeHtml(statusText)}</span>
        <button type="button" class="mp-btn mp-btn-sm ${aiCompanionsEnabled ? 'mp-btn-accent' : ''}" id="mp-toggle-ai">
          ${aiCompanionsEnabled ? '🤖 关闭 AI 旅伴' : '🤖 召唤 AI 旅伴体验联机'}
        </button>
      </div>

      ${roomControlHtml}

      <div class="mp-section-head">
        <h4>🏝️ 当前海岛在线队友 (${teammates.length + 1}/8)</h4>
      </div>
      <div class="mp-member-list">
        <div class="mp-member-row is-me">
          <div class="mp-avatar-badge" style="background:${escapeHtml(profile.avatarColor)}">${escapeHtml(profile.nickname.slice(0, 1))}</div>
          <div class="mp-member-info">
            <div class="mp-member-name"><strong>${escapeHtml(profile.nickname)}</strong> <span class="mp-pill-tag">我</span></div>
            <div class="mp-member-sub">ID: ${escapeHtml(profile.playerId)}</div>
          </div>
        </div>
        ${rosterHtml}
      </div>
    `;

    // Bind Room Tab listeners
    document.getElementById('mp-save-profile')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-nickname-input') as HTMLInputElement | null;
      if (inp) {
        this.mp.updateProfile(inp.value);
        this.callbacks.onToast('✅ 个人昵称已更新');
      }
    });
    document.getElementById('mp-copy-id')?.addEventListener('click', () => {
      void navigator.clipboard?.writeText(this.mp.profile.playerId);
      this.callbacks.onToast(`📋 已复制好友 ID：${this.mp.profile.playerId}`);
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const c = btn.dataset.mpColor;
        if (c) this.mp.updateProfile(this.mp.profile.nickname, c);
      });
    });
    document.getElementById('mp-toggle-ai')?.addEventListener('click', () => {
      this.mp.toggleAiCompanions();
    });
    document.getElementById('mp-create-room')?.addEventListener('click', () => {
      this.mp.createRoom();
    });
    document.getElementById('mp-join-room')?.addEventListener('click', () => {
      const inp = document.getElementById('mp-join-code-input') as HTMLInputElement | null;
      if (inp) this.mp.joinRoom(inp.value);
    });
    document.getElementById('mp-copy-invite')?.addEventListener('click', () => {
      const url = this.mp.getInviteUrl();
      void navigator.clipboard?.writeText(url);
      this.callbacks.onToast(`🔗 已复制联机邀请链接（房号 ${this.mp.roomCode}）！发给好友打开即连`);
    });
    document.getElementById('mp-leave-room')?.addEventListener('click', () => {
      this.mp.leaveRoom();
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-tp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mpTp;
        if (id) {
          this.callbacks.onTeleportTo(id);
          this.close();
        }
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-add-peer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mpAddPeer;
        if (id) this.mp.addFriendById(id);
      });
    });
  }

  private renderFriendsTab(): void {
    if (!this.body) return;
    const reqs = this.mp.incomingRequests;
    const friends = this.mp.friends;

    const reqHtml =
      reqs.length === 0
        ? ''
        : `
          <div class="mp-section-head"><h4>💌 待处理好友申请 (${reqs.length})</h4></div>
          <div class="mp-member-list">
            ${reqs
              .map(
                (r) => `
                <div class="mp-member-row">
                  <div class="mp-avatar-badge" style="background:${escapeHtml(r.avatarColor)}">${escapeHtml(r.nickname.slice(0, 1))}</div>
                  <div class="mp-member-info">
                    <div class="mp-member-name"><strong>${escapeHtml(r.nickname)}</strong> <span class="mp-pill-lv">Lv.${r.level}</span></div>
                    <div class="mp-member-sub">ID: ${escapeHtml(r.id)} 请求加你为好友</div>
                  </div>
                  <div class="mp-member-actions">
                    <button type="button" class="mp-btn mp-btn-sm mp-btn-primary" data-mp-accept="${escapeHtml(r.id)}">同意</button>
                    <button type="button" class="mp-btn mp-btn-sm" data-mp-decline="${escapeHtml(r.id)}">忽略</button>
                  </div>
                </div>
              `,
              )
              .join('')}
          </div>
        `;

    const listHtml =
      friends.length === 0
        ? `<div class="mp-empty-box">还没有好友哦～ 在上方输入好友 ID（如 <strong>MK-XXXX</strong>），或在联机房间中直接点击队友旁的「+ 加好友」！</div>`
        : friends
            .map((f) => {
              const inRoom = this.mp.remotePlayers.has(f.id);
              const canGift = this.mp.canGiftToday(f);
              return `
                <div class="mp-member-row">
                  <div class="mp-avatar-badge" style="background:${escapeHtml(f.avatarColor)}">${escapeHtml(f.nickname.slice(0, 1))}</div>
                  <div class="mp-member-info">
                    <div class="mp-member-name">
                      <strong>${escapeHtml(f.nickname)}</strong>
                      <span class="mp-pill-lv">Lv.${f.level}</span>
                      ${inRoom ? '<span class="mp-pill-tag is-live">🟢 同岛中</span>' : '<span class="mp-pill-tag">⚪ 离线</span>'}
                    </div>
                    <div class="mp-member-sub">ID: ${escapeHtml(f.id)}${f.lastRoomCode ? ` · 最近房间 ${escapeHtml(f.lastRoomCode)}` : ''}</div>
                  </div>
                  <div class="mp-member-actions">
                    ${inRoom ? `<button type="button" class="mp-btn mp-btn-sm" data-mp-tp="${escapeHtml(f.id)}">📍 传送</button>` : ''}
                    ${
                      !inRoom && f.lastRoomCode
                        ? `<button type="button" class="mp-btn mp-btn-sm mp-btn-accent" data-mp-join-friend="${escapeHtml(f.lastRoomCode)}">🚀 进房</button>`
                        : ''
                    }
                    <button type="button" class="mp-btn mp-btn-sm ${canGift ? 'mp-btn-primary' : ''}" data-mp-gift="${escapeHtml(f.id)}" ${canGift ? '' : 'disabled'}>
                      ${canGift ? '🎁 赠礼 +30🪙' : '已赠礼'}
                    </button>
                    <button type="button" class="mp-btn mp-btn-sm mp-btn-ghost" data-mp-rm="${escapeHtml(f.id)}" title="移除好友">✕</button>
                  </div>
                </div>
              `;
            })
            .join('');

    this.body.innerHTML = `
      <div class="mp-add-friend-bar">
        <input type="text" id="mp-add-id-input" class="mp-input" placeholder="输入好友 ID（例如 MK-7X4K）" maxlength="16" />
        <input type="text" id="mp-add-nick-input" class="mp-input" placeholder="备注昵称（选填）" maxlength="14" />
        <button type="button" class="mp-btn mp-btn-primary" id="mp-add-friend-btn">+ 添加好友</button>
      </div>
      ${reqHtml}
      <div class="mp-section-head">
        <h4>👥 我的好友 (${friends.length}) · 每日互赠心意可领 +30🪙 & +5💖</h4>
      </div>
      <div class="mp-member-list">${listHtml}</div>
    `;

    document.getElementById('mp-add-friend-btn')?.addEventListener('click', () => {
      const idInp = document.getElementById('mp-add-id-input') as HTMLInputElement | null;
      const nickInp = document.getElementById('mp-add-nick-input') as HTMLInputElement | null;
      if (idInp && this.mp.addFriendById(idInp.value, nickInp?.value)) {
        idInp.value = '';
        if (nickInp) nickInp.value = '';
      }
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-accept]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpAccept) this.mp.acceptFriendRequest(btn.dataset.mpAccept);
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-decline]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpDecline) this.mp.declineFriendRequest(btn.dataset.mpDecline);
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-gift]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mpGift;
        if (!id) return;
        const res = this.mp.sendDailyGift(id);
        if (res.ok) {
          this.callbacks.onDailyGiftClaimed(res.coins, res.hearts);
        }
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-rm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpRm) this.mp.removeFriend(btn.dataset.mpRm);
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-tp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpTp) {
          this.callbacks.onTeleportTo(btn.dataset.mpTp);
          this.close();
        }
      });
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-join-friend]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpJoinFriend) {
          this.activeTab = 'room';
          this.mp.joinRoom(btn.dataset.mpJoinFriend);
        }
      });
    });
  }

  private renderChatTab(): void {
    if (!this.body) return;
    const msgs = this.mp.chatMessages;
    const logHtml =
      msgs.length === 0
        ? `<div class="mp-empty-box">暂无消息～ 点击下方快捷短语或输入文字，发送后会同步显示在角色头顶的 3D 气泡上！</div>`
        : msgs
            .map(
              (m) => `
                <div class="mp-chat-msg ${m.system ? 'is-sys' : m.senderId === this.mp.profile.playerId ? 'is-self' : ''}">
                  <strong style="color:${escapeHtml(m.senderColor)}">${escapeHtml(m.senderName)}：</strong>
                  <span>${escapeHtml(m.text)}</span>
                </div>
              `,
            )
            .join('');

    const quickHtml = QUICK_CHATS.map(
      (q) => `<button type="button" class="mp-quick-chip" data-mp-quick="${escapeHtml(q)}">${escapeHtml(q)}</button>`,
    ).join('');

    this.body.innerHTML = `
      <div class="mp-chat-log" id="mp-chat-log">${logHtml}</div>
      <div class="mp-quick-row">${quickHtml}</div>
      <div class="mp-inline-form">
        <input type="text" id="mp-chat-input" class="mp-input" placeholder="发一句消息同步给全岛好友..." maxlength="80" />
        <button type="button" class="mp-btn mp-btn-primary" id="mp-chat-send">发送</button>
      </div>
    `;

    const logEl = document.getElementById('mp-chat-log');
    if (logEl) logEl.scrollTop = logEl.scrollHeight;

    const sendNow = () => {
      const inp = document.getElementById('mp-chat-input') as HTMLInputElement | null;
      if (inp && inp.value.trim()) {
        this.mp.sendChat(inp.value);
        inp.value = '';
      }
    };
    document.getElementById('mp-chat-send')?.addEventListener('click', sendNow);
    document.getElementById('mp-chat-input')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendNow();
    });
    this.body.querySelectorAll<HTMLButtonElement>('[data-mp-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.mpQuick) this.mp.sendChat(btn.dataset.mpQuick);
      });
    });
  }
}
