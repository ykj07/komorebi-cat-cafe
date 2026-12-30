import './styles/main.css';
import { CanvasRenderer } from './canvas/renderer.ts';
import { AudioEngine } from './engine/audio.ts';
import type { ActionEmoteId, SkillId } from './data/skills.ts';
import { GameEngine } from './engine/game.ts';
import { Scene3DRenderer, type NearbyPrompt } from './scene3d/renderer3d.ts';
import type { HotbarItemId, WaterZone } from './types.ts';
import { FishingController } from './ui/fishingGame.ts';
import { VirtualJoystick } from './ui/joystick.ts';
import { MultiplayerManager } from './multiplayer/multiplayerManager.ts';
import { MultiplayerUI } from './ui/multiplayerUI.ts';
import { UIController } from './ui/ui.ts';

interface GameRenderer {
  resize(): void;
  render(dt: number): void;
  capturePolaroidDataUrl(): string;
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  const overlay = document.getElementById('overlay-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas element #game-canvas not found');
  }

  const audio = new AudioEngine();
  const engine = new GameEngine(audio);

  let renderer: GameRenderer;
  let scene3d: Scene3DRenderer | null = null;
  const camBtn = document.getElementById('btn-camera-preset') as HTMLButtonElement | null;
  const camLabel = document.getElementById('camera-preset-label');
  const fpvBtn = document.getElementById('btn-fpv-toggle') as HTMLButtonElement | null;
  const fpvLabel = document.getElementById('fpv-label');
  const sprintBtn = document.getElementById('btn-sprint-toggle') as HTMLButtonElement | null;
  const sprintLabel = document.getElementById('sprint-label');
  const jumpBtn = document.getElementById('btn-jump') as HTMLButtonElement | null;
  const waveBtn = document.getElementById('btn-wave') as HTMLButtonElement | null;
  const skillDock = document.getElementById('skill-dock');
  const actionDrawer = document.getElementById('action-emote-drawer');
  const vehicleBtn = document.getElementById('btn-vehicle') as HTMLButtonElement | null;
  const vehicleIcon = document.getElementById('btn-vehicle-icon');
  const vehicleLabel = document.getElementById('btn-vehicle-label');
  const playerHpPill = document.getElementById('player-hp-pill');
  const playerHpVal = document.getElementById('player-hp-val');
  const playerHpFill = document.getElementById('player-hp-fill');
  const playerLvVal = document.getElementById('player-lv-val');
  const playerXpVal = document.getElementById('player-xp-val');
  const playerXpFill = document.getElementById('player-xp-fill');
  const navCompassBanner = document.getElementById('nav-compass-banner');
  const enemyWaveBtn = document.getElementById('btn-enemy-wave') as HTMLButtonElement | null;
  const enemyCountVal = document.getElementById('enemy-count-val');
  const nearbyBtn = document.getElementById('btn-nearby-action') as HTMLButtonElement | null;
  const nearbyLabel = document.getElementById('nearby-action-label');
  const hintBar = document.getElementById('stage-hint-bar');
  const joyBase = document.getElementById('virtual-joystick');
  const joyKnob = document.getElementById('joystick-knob');
  const hotbarDock = document.getElementById('hotbar-dock');
  const fpvSensBar = document.getElementById('fpv-sens-bar');
  const fpvSensVal = document.getElementById('fpv-sens-val');
  const sensDownBtn = document.getElementById('btn-sens-down') as HTMLButtonElement | null;
  const sensUpBtn = document.getElementById('btn-sens-up') as HTMLButtonElement | null;
  const weaponActionRow = document.getElementById('weapon-action-row');
  const ammoPill = document.getElementById('ammo-pill');
  const ammoText = document.getElementById('ammo-text');
  const ammoReloadTrack = document.getElementById('ammo-reload-track');
  const ammoReloadFill = document.getElementById('ammo-reload-fill');
  const reloadWeaponBtn = document.getElementById('btn-reload-weapon') as HTMLButtonElement | null;
  const shopOpenBtn = document.getElementById('btn-shop-open') as HTMLButtonElement | null;
  const scopeToggleBtn = document.getElementById('btn-scope-toggle') as HTMLButtonElement | null;
  const fireWeaponBtn = document.getElementById('btn-fire-weapon') as HTMLButtonElement | null;
  const heavySlashBtn = document.getElementById('btn-heavy-slash') as HTMLButtonElement | null;
  const scopeOverlay = document.getElementById('sniper-scope-overlay');
  const scopeRangeLabel = document.getElementById('scope-range-label');
  const hitmarkerFlash = document.getElementById('hitmarker-flash');
  const joystick = joyBase && joyKnob ? new VirtualJoystick(joyBase, joyKnob) : null;

  const fishing = new FishingController(engine, (zone: WaterZone) => {
    scene3d?.spawnFishingSplash(zone);
  });

  let hitmarkerTimer = 0;

  const syncSensitivityUI = () => {
    const sens = engine.state.settings.lookSensitivity;
    const inv = engine.state.settings.invertLookY;
    if (fpvSensVal) fpvSensVal.textContent = `${sens.toFixed(2)}×`;
    scene3d?.setLookSensitivity(sens);
    scene3d?.setInvertLookY(inv);
  };

  const handlePromptChange = (prompt: NearbyPrompt | null) => {
    if (!nearbyBtn || !nearbyLabel) return;
    if (prompt && !fishing.isOpen()) {
      nearbyLabel.textContent = prompt.label;
      nearbyBtn.hidden = false;
    } else {
      nearbyBtn.hidden = true;
    }
  };

  const handleHotbarChange = (item: HotbarItemId) => {
    if (hotbarDock) {
      hotbarDock.querySelectorAll<HTMLButtonElement>('.hotbar-slot').forEach((btn) => {
        btn.classList.toggle('is-active', btn.dataset.slot === item);
      });
    }
    const isGun =
      item === 'sniper' ||
      item === 'rifle' ||
      item === 'pistol' ||
      item === 'shotgun' ||
      item === 'smg';
    const isKnife = item === 'knife';
    if (weaponActionRow) {
      weaponActionRow.hidden = !isGun && !isKnife;
    }
    if (ammoPill) ammoPill.hidden = !isGun;
    if (reloadWeaponBtn) reloadWeaponBtn.hidden = !isGun;
    if (scopeToggleBtn) {
      if (isKnife) {
        scopeToggleBtn.hidden = false;
        scopeToggleBtn.classList.remove('is-active');
        scopeToggleBtn.textContent = '✨ 检视转刀 (F)';
      } else if (item === 'sniper') {
        scopeToggleBtn.hidden = false;
        scopeToggleBtn.textContent = '🔭 开镜 (F)';
      } else {
        scopeToggleBtn.hidden = true;
      }
    }
    if (fireWeaponBtn) {
      fireWeaponBtn.textContent = isKnife ? '🗡️ 斩击' : '💥 开火';
    }
    if (heavySlashBtn) {
      heavySlashBtn.hidden = !isKnife;
    }
  };

  const handleScopeChange = (scoped: boolean) => {
    if (scopeOverlay) {
      scopeOverlay.hidden = !scoped;
    }
    if (scopeToggleBtn) {
      scopeToggleBtn.classList.toggle('is-active', scoped);
      scopeToggleBtn.textContent = scoped ? '🔭 退出倍镜 (F)' : '🔭 开镜 (F)';
    }
  };

  const handleHitMarker = (bullseye: boolean, coins: number, distMeters: number) => {
    if (!hitmarkerFlash) return;
    hitmarkerFlash.hidden = false;
    hitmarkerFlash.classList.toggle('is-bullseye', bullseye);
    hitmarkerFlash.textContent = bullseye ? `✕ 红心 +${coins}🪙` : `✕ +${coins}🪙 (${Math.round(distMeters)}m)`;
    hitmarkerTimer = 0.65;
  };

  const handleFpvChange = (isFpv: boolean) => {
    if (fpvBtn && fpvLabel) {
      fpvBtn.classList.toggle('is-fpv-active', isFpv);
      fpvLabel.textContent = isFpv ? '退出第一视角 (V)' : '第一视角 (V)';
    }
    if (hotbarDock) {
      hotbarDock.classList.toggle('is-fpv-focus', isFpv);
    }
    if (fpvSensBar) {
      fpvSensBar.hidden = !isFpv;
    }
    if (hintBar) {
      hintBar.innerHTML = isFpv
        ? '<span>👁️ 第一视角</span><span>🖱️ 移动鼠标自由转头（点击锁定360°）</span><span>🦘 空格跳跃 · 1-5 切枪/钓竿 · 左键开火 · 右键/F 开镜</span><span>🎯 V 退出</span>'
        : '<span>🕹️ 摇杆 / WASD 走位 · 🦘 空格跳跃</span><span>🔢 1-5 物品栏 · 👁️ V 第一视角鼠标转头</span><span>🌊 荷塘淡水 / 海岸咸水双钓场</span><span>📖 右上角手账含灵敏度</span>';
    }
  };

  try {
    if (!overlay) throw new Error('Missing overlay canvas');
    const r3d = new Scene3DRenderer(
      canvas,
      overlay,
      engine,
      handlePromptChange,
      handleFpvChange,
      (zone: WaterZone) => fishing.open(zone),
      handleHotbarChange,
      handleScopeChange,
      handleHitMarker,
    );
    renderer = r3d;
    scene3d = r3d;
    syncSensitivityUI();
    engine.subscribe(syncSensitivityUI);

    if (sensDownBtn) {
      sensDownBtn.addEventListener('click', () => {
        sensDownBtn.blur();
        engine.setLookSensitivity(engine.state.settings.lookSensitivity - 0.15);
      });
    }
    if (sensUpBtn) {
      sensUpBtn.addEventListener('click', () => {
        sensUpBtn.blur();
        engine.setLookSensitivity(engine.state.settings.lookSensitivity + 0.15);
      });
    }

    if (camBtn && camLabel) {
      camLabel.textContent = r3d.getCameraPresetLabel();
      camBtn.addEventListener('click', () => {
        camBtn.blur();
        audio.unlock();
        audio.playSparkle();
        camLabel.textContent = r3d.cycleCameraPreset();
      });
    }
    if (fpvBtn) {
      fpvBtn.addEventListener('click', () => {
        fpvBtn.blur();
        audio.unlock();
        audio.playSparkle();
        r3d.toggleFirstPerson();
      });
    }
    if (sprintBtn && sprintLabel) {
      sprintBtn.addEventListener('click', () => {
        sprintBtn.blur();
        audio.unlock();
        const active = r3d.toggleSprint();
        sprintBtn.classList.toggle('is-fpv-active', active);
        sprintLabel.textContent = active ? '疾跑开启 ⚡' : '漫步 / 疾跑';
      });
    }
    if (jumpBtn) {
      jumpBtn.addEventListener('click', () => {
        jumpBtn.blur();
        r3d.triggerJump();
      });
    }
    if (waveBtn) {
      waveBtn.addEventListener('click', () => {
        waveBtn.blur();
        if (actionDrawer) {
          actionDrawer.hidden = !actionDrawer.hidden;
        } else {
          r3d.triggerEmote('wave');
        }
      });
    }
    if (actionDrawer) {
      actionDrawer.querySelectorAll<HTMLButtonElement>('.action-emote-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          btn.blur();
          const emote = btn.dataset.emote as ActionEmoteId | undefined;
          if (!emote) return;
          r3d.triggerEmote(emote);
          actionDrawer.hidden = true;
        });
      });
    }
    if (skillDock) {
      skillDock.querySelectorAll<HTMLButtonElement>('.skill-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          btn.blur();
          const sk = btn.dataset.skill as SkillId | undefined;
          if (sk) r3d.castSkill(sk);
        });
      });
    }
    if (enemyWaveBtn) {
      enemyWaveBtn.addEventListener('click', () => {
        enemyWaveBtn.blur();
        r3d.respawnEnemyWave();
      });
    }
    if (nearbyBtn) {
      nearbyBtn.addEventListener('click', () => {
        nearbyBtn.blur();
        r3d.triggerNearbyInteraction();
      });
    }
    if (hotbarDock) {
      hotbarDock.querySelectorAll<HTMLButtonElement>('.hotbar-slot').forEach((btn) => {
        btn.addEventListener('click', () => {
          btn.blur();
          audio.unlock();
          const slot = btn.dataset.slot as HotbarItemId | undefined;
          if (!slot) return;
          r3d.setHotbarItem(slot);
          // Selecting a firearm or melee knife automatically invites the player into immersive First-Person View!
          if (
            (slot === 'knife' ||
              ((slot === 'sniper' ||
                slot === 'rifle' ||
                slot === 'pistol' ||
                slot === 'shotgun' ||
                slot === 'smg') &&
                engine.hasEquipment(slot))) &&
            !r3d.isInFirstPerson()
          ) {
            r3d.setFirstPerson(true);
          }
        });
      });
    }
    const syncHotbarLocks = () => {
      if (!hotbarDock) return;
      hotbarDock.querySelectorAll<HTMLButtonElement>('.hotbar-slot').forEach((btn) => {
        const slot = btn.dataset.slot;
        if (slot === 'shotgun' || slot === 'smg') {
          btn.classList.toggle('is-locked', !engine.hasEquipment(slot));
        }
      });
      r3d.syncKnifeAppearance();
    };
    syncHotbarLocks();
    engine.subscribe(syncHotbarLocks);

    if (reloadWeaponBtn) {
      reloadWeaponBtn.addEventListener('click', () => {
        reloadWeaponBtn.blur();
        r3d.startReload();
      });
    }
    if (scopeToggleBtn) {
      scopeToggleBtn.addEventListener('click', () => {
        scopeToggleBtn.blur();
        if (r3d.isKnifeEquipped()) {
          r3d.inspectKnife();
        } else {
          r3d.toggleSniperScope();
        }
      });
    }
    if (vehicleBtn) {
      vehicleBtn.addEventListener('click', () => {
        vehicleBtn.blur();
        r3d.toggleVehicle();
      });
    }
    if (fireWeaponBtn) {
      fireWeaponBtn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        fireWeaponBtn.blur();
        r3d.setTriggerHeld(true);
      });
      const stopAutoFire = () => r3d.setTriggerHeld(false);
      fireWeaponBtn.addEventListener('pointerup', stopAutoFire);
      fireWeaponBtn.addEventListener('pointerleave', stopAutoFire);
      fireWeaponBtn.addEventListener('pointercancel', stopAutoFire);
    }
    if (heavySlashBtn) {
      heavySlashBtn.addEventListener('click', () => {
        heavySlashBtn.blur();
        r3d.slashKnife(true);
      });
    }
    (window as unknown as Record<string, unknown>).__komorebi = { engine, scene3d: r3d };
  } catch {
    renderer = new CanvasRenderer(canvas, engine);
    if (camBtn) camBtn.hidden = true;
    if (fpvBtn) fpvBtn.hidden = true;
    if (sprintBtn) sprintBtn.hidden = true;
    if (nearbyBtn) nearbyBtn.hidden = true;
    if (joyBase) joyBase.hidden = true;
    if (hotbarDock) hotbarDock.hidden = true;
    const mmWrap = document.getElementById('valley-minimap');
    if (mmWrap) mmWrap.hidden = true;
    if (overlay) overlay.hidden = true;
  }

  const handleTakePhoto = () => {
    const dataUrl = renderer.capturePolaroidDataUrl();
    engine.recordPhotoTaken();
    const link = document.createElement('a');
    link.download = `komorebi-cat-cafe-3d-day${engine.state.dayCount}.png`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const ui = new UIController(engine, handleTakePhoto);
  if (shopOpenBtn) {
    shopOpenBtn.addEventListener('click', () => {
      shopOpenBtn.blur();
      audio.unlock();
      ui.openShopTab();
    });
  }

  window.addEventListener('resize', () => renderer.resize());
  window.addEventListener('beforeunload', () => engine.saveNow());

  let lastTime = performance.now();
  let uiAccum = 0;

  const frame = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    fishing.update(Math.min(dt, 0.1));

    if (hitmarkerTimer > 0) {
      hitmarkerTimer -= dt;
      if (hitmarkerTimer <= 0 && hitmarkerFlash) {
        hitmarkerFlash.hidden = true;
      }
    }

    if (scene3d) {
      if (joystick) {
        const v = joystick.getVector();
        scene3d.setJoystickInput(v.x, v.y);
      }
      scene3d.setFishingVisualState(fishing.getVisualState());
      if (ammoPill && ammoText) {
        const a = scene3d.getAmmoState();
        if (a.equipped) {
          if (a.reloading) {
            ammoText.textContent = `🔄 换弹 ${Math.round(a.reloadProgress * 100)}%`;
            ammoPill.classList.add('is-reloading');
            ammoPill.classList.remove('is-low');
            if (ammoReloadTrack && ammoReloadFill) {
              ammoReloadTrack.hidden = false;
              ammoReloadFill.style.width = `${Math.round(a.reloadProgress * 100)}%`;
            }
          } else {
            ammoText.textContent = `🔫 ${a.ammo} / ${a.maxAmmo}`;
            ammoPill.classList.remove('is-reloading');
            ammoPill.classList.toggle('is-low', a.ammo <= Math.max(1, Math.floor(a.maxAmmo * 0.25)));
            if (ammoReloadTrack) ammoReloadTrack.hidden = true;
          }
        }
      }
      if (scopeRangeLabel && scene3d.isSniperScoped()) {
        const m = scene3d.getAimRangeMeters();
        scopeRangeLabel.textContent = m > 0 ? `🎯 锁定目标：${m} m` : '测距：自由瞄准中';
      }
      if (playerHpPill && playerHpVal && playerHpFill) {
        const hpState = scene3d.getPlayerHpStatus();
        const pct = Math.max(0, Math.min(100, Math.round((hpState.hp / hpState.maxHp) * 100)));
        playerHpVal.textContent = `${hpState.hp}/${hpState.maxHp}`;
        playerHpFill.style.width = `${pct}%`;
        playerHpPill.classList.toggle('is-low', pct <= 35);
      }
      if (playerLvVal && playerXpVal && playerXpFill) {
        const lv = Math.max(1, engine.state.playerLevel ?? 1);
        const xp = Math.max(0, engine.state.playerXp ?? 0);
        const need = engine.getXpForNextLevel(lv);
        playerLvVal.textContent = `⭐ Lv.${lv}`;
        playerXpVal.textContent = `${xp}/${need}`;
        playerXpFill.style.width = `${Math.min(100, Math.round((xp / Math.max(1, need)) * 100))}%`;
      }
      if (navCompassBanner) {
        const navText = scene3d.getNavigationHint();
        navCompassBanner.hidden = !navText;
        if (navText && navCompassBanner.textContent !== navText) {
          navCompassBanner.textContent = navText;
        }
      }
      if (enemyCountVal) {
        const es = scene3d.getEnemyStatus();
        const txt = `${es.alive}/${es.total}`;
        if (enemyCountVal.textContent !== txt) enemyCountVal.textContent = txt;
      }
      if (skillDock) {
        const cds = scene3d.getSkillCooldowns();
        skillDock.querySelectorAll<HTMLButtonElement>('.skill-btn').forEach((btn) => {
          const sk = btn.dataset.skill as SkillId | undefined;
          if (!sk) return;
          const rem = cds[sk] ?? 0;
          const cdEl = btn.querySelector<HTMLElement>('.skill-cd');
          btn.classList.toggle('is-cd', rem > 0.05);
          if (cdEl) {
            cdEl.hidden = rem <= 0.05;
            if (rem > 0.05) cdEl.textContent = `${rem.toFixed(1)}s`;
          }
        });
      }
      if (vehicleBtn && vehicleIcon && vehicleLabel) {
        const vs = scene3d.getVehicleStatus();
        vehicleBtn.classList.toggle('is-driving', vs.active !== 'none');
        if (vs.active === 'boat') {
          vehicleIcon.textContent = '⚓';
          vehicleLabel.textContent = vs.speedKnots > 1 ? `离船 (${vs.speedKnots}节 · B)` : '离船登岸 (B)';
        } else if (vs.active === 'car') {
          vehicleIcon.textContent = '🚪';
          vehicleLabel.textContent = vs.speedKnots > 1 ? `下车 (${vs.speedKnots}km/h)` : '下车 (B)';
        } else if (vs.nearby === 'boat') {
          vehicleIcon.textContent = '🚤';
          vehicleLabel.textContent = '登船出海 (B)';
        } else if (vs.nearby === 'car') {
          vehicleIcon.textContent = '🚗';
          vehicleLabel.textContent = '驾驶越野车 (B)';
        } else {
          vehicleIcon.textContent = '🚤';
          vehicleLabel.textContent = '载具/出海 (B)';
        }
      }
    }

    engine.update(dt);
    if (scene3d) {
      mp.update(dt, scene3d.getLocalPlayerSnapshot());
      scene3d.syncRemotePlayers(mp.remotePlayers, dt);
    }
    renderer.render(dt);

    uiAccum += dt;
    if (uiAccum >= 0.2) {
      uiAccum = 0;
      ui.tickRenderPanel();
    }

    requestAnimationFrame(frame);
  };

  let mpUi: MultiplayerUI | null = null;
  const mp = new MultiplayerManager({
    onToast: (msg) => engine.pushToast('🌐', '联机与好友', msg),
    onGiftReceived: (fromName, coins, hearts) => {
      engine.grantSocialReward(coins, hearts, `收到 ${fromName} 的好友赠礼！`, `获得 +${coins} 🪙 +${hearts} 💖`);
    },
    onRemoteSkill: (_pid, skillId, x, y, z) => {
      scene3d?.spawnRemoteSkillVfx(skillId, x, y, z);
    },
    onChange: () => mpUi?.render(),
  });
  mpUi = new MultiplayerUI(mp, {
    onTeleportTo: (playerId) => {
      if (scene3d?.teleportToRemotePlayer(playerId)) {
        engine.pushToast('📍', '好友传送', '已瞬移到队友身边！');
      }
    },
    onDailyGiftClaimed: (coins, hearts) => {
      engine.grantSocialReward(coins, hearts, '好友每日赠礼回赠！', `获得 +${coins} 🪙 +${hearts} 💖`);
    },
    onToast: (msg) => engine.pushToast('🌐', '联机与好友', msg),
  });
  mp.checkAutoJoinFromUrl();

  requestAnimationFrame(frame);
}

bootstrap();
