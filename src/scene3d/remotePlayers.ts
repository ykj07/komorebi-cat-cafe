import * as THREE from 'three';
import type { RemotePlayerState } from '../multiplayer/multiplayerManager.ts';
import { getGroundHeight } from './collision.ts';
import { buildPlayerAvatar, type PlayerAvatarRig } from './models.ts';

interface RemoteAvatarEntry {
  id: string;
  rig: PlayerAvatarRig;
  ring: THREE.Mesh;
  nameSprite: THREE.Sprite;
  chatSprite: THREE.Sprite;
  lastNameKey: string;
  lastChatText: string;
  curX: number;
  curY: number;
  curZ: number;
  curYaw: number;
  walkPhase: number;
}

function makeLabelTexture(text: string, accentColor: string, isBubble = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = isBubble ? 512 : 384;
  canvas.height = isBubble ? 112 : 84;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  const padX = 24;
  const r = isBubble ? 26 : 24;
  const w = canvas.width - padX * 2;
  const h = canvas.height - 20;
  const x = padX;
  const y = 10;

  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = isBubble ? 'rgba(255, 252, 245, 0.94)' : 'rgba(22, 24, 34, 0.78)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentColor;
  ctx.stroke();

  ctx.font = isBubble
    ? '600 28px "Noto Sans SC", system-ui, sans-serif'
    : '700 28px "Noto Sans SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = isBubble ? '#2b2019' : '#ffffff';
  const clipped = text.length > (isBubble ? 18 : 14) ? `${text.slice(0, isBubble ? 17 : 13)}…` : text;
  ctx.fillText(clipped, canvas.width / 2, canvas.height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class RemotePlayers3DSystem {
  public readonly root = new THREE.Group();
  private entries = new Map<string, RemoteAvatarEntry>();

  public sync(remoteMap: Map<string, RemotePlayerState>, dt: number, elapsed: number): void {
    const now = performance.now();

    // Remove disconnected players
    for (const [id, entry] of this.entries) {
      if (!remoteMap.has(id)) {
        this.root.remove(entry.rig.group);
        (entry.nameSprite.material as THREE.SpriteMaterial).map?.dispose();
        (entry.chatSprite.material as THREE.SpriteMaterial).map?.dispose();
        this.entries.delete(id);
      }
    }

    // Add or update active teammates
    for (const [id, state] of remoteMap) {
      let entry = this.entries.get(id);
      if (!entry) {
        const rig = buildPlayerAvatar();
        const ringMat = new THREE.MeshBasicMaterial({
          color: state.avatarColor || '#38b6ff',
          transparent: true,
          opacity: 0.78,
          side: THREE.DoubleSide,
        });
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 28), ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        rig.group.add(ring);

        const nameKey = `Lv.${state.level} ${state.nickname}`;
        const nameTex = makeLabelTexture(nameKey, state.avatarColor || '#38b6ff', false);
        const nameSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: nameTex, transparent: true, depthTest: false }),
        );
        nameSprite.position.set(0, 2.38, 0);
        nameSprite.scale.set(2.1, 0.46, 1);
        nameSprite.renderOrder = 10;
        rig.group.add(nameSprite);

        const chatSprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ transparent: true, depthTest: false }),
        );
        chatSprite.position.set(0, 2.95, 0);
        chatSprite.scale.set(2.75, 0.6, 1);
        chatSprite.visible = false;
        chatSprite.renderOrder = 11;
        rig.group.add(chatSprite);

        const gy = getGroundHeight(state.x, state.z);
        rig.group.position.set(state.x, gy, state.z);
        rig.group.rotation.y = state.yaw;
        this.root.add(rig.group);

        entry = {
          id,
          rig,
          ring,
          nameSprite,
          chatSprite,
          lastNameKey: nameKey,
          lastChatText: '',
          curX: state.x,
          curY: gy,
          curZ: state.z,
          curYaw: state.yaw,
          walkPhase: Math.random() * Math.PI * 2,
        };
        this.entries.set(id, entry);
      }

      // Smooth interpolation
      const lerpFactor = Math.min(1, dt * 11);
      entry.curX += (state.x - entry.curX) * lerpFactor;
      entry.curZ += (state.z - entry.curZ) * lerpFactor;
      const targetY = getGroundHeight(entry.curX, entry.curZ) + Math.max(0, state.jumpY);
      entry.curY += (targetY - entry.curY) * Math.min(1, dt * 14);

      // Shortest-angle yaw lerp
      let dyaw = state.yaw - entry.curYaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      entry.curYaw += dyaw * Math.min(1, dt * 12);

      entry.rig.group.position.set(entry.curX, entry.curY, entry.curZ);
      entry.rig.group.rotation.y = entry.curYaw;

      // Subtle animated walk / idle bob
      const moving = state.speed > 0.25;
      if (moving) {
        entry.walkPhase += dt * Math.min(12, 5 + state.speed * 1.4);
      }
      const stride = moving ? Math.sin(entry.walkPhase) * 0.55 : 0;
      entry.rig.leftLeg.rotation.x = stride;
      entry.rig.rightLeg.rotation.x = -stride;
      entry.rig.leftArm.rotation.x = -stride * 0.7;
      entry.rig.rightArm.rotation.x = state.emote === 'wave' ? -1.4 + Math.sin(elapsed * 10) * 0.35 : stride * 0.7;
      entry.rig.bodyPivot.position.y = moving ? Math.abs(Math.sin(entry.walkPhase)) * 0.08 : Math.sin(elapsed * 2.2) * 0.02;

      // Pulse feet ring gently
      entry.ring.scale.setScalar(1 + Math.sin(elapsed * 3.2) * 0.06);

      // Refresh nameplate if level or nickname changed
      const nameKey = `${state.isHost ? '👑' : '⭐'}Lv.${state.level} ${state.nickname}`;
      if (nameKey !== entry.lastNameKey) {
        entry.lastNameKey = nameKey;
        const mat = entry.nameSprite.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.map = makeLabelTexture(nameKey, state.avatarColor || '#38b6ff', false);
        mat.needsUpdate = true;
      }

      // Show or hide floating chat bubble
      const showBubble = Boolean(state.chatBubble && state.chatBubbleUntil && now < state.chatBubbleUntil);
      entry.chatSprite.visible = showBubble;
      if (showBubble && state.chatBubble && state.chatBubble !== entry.lastChatText) {
        entry.lastChatText = state.chatBubble;
        const mat = entry.chatSprite.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.map = makeLabelTexture(state.chatBubble, state.avatarColor || '#38b6ff', true);
        mat.needsUpdate = true;
      }
    }
  }

  public getRemotePosition(playerId: string): THREE.Vector3 | null {
    const entry = this.entries.get(playerId);
    if (!entry) return null;
    return entry.rig.group.position.clone();
  }
}
