import './styles/main.css';
import { CanvasRenderer } from './canvas/renderer.ts';
import { AudioEngine } from './engine/audio.ts';
import { GameEngine } from './engine/game.ts';
import { Scene3DRenderer, type NearbyPrompt } from './scene3d/renderer3d.ts';
import type { HotbarItemId, WaterZone } from './types.ts';
import { FishingController } from './ui/fishingGame.ts';
import { VirtualJoystick } from './ui/joystick.ts';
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
  const scopeToggleBtn = document.getElementById('btn-scope-toggle') as HTMLButtonElement | null;
  const fireWeaponBtn = document.getElementById('btn-fire-weapon') as HTMLButtonElement | null;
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
    const isGun = item === 'sniper' || item === 'rifle' || item === 'pistol';
    if (weaponActionRow) {
      weaponActionRow.hidden = !isGun;
    }
    if (scopeToggleBtn) {
      scopeToggleBtn.hidden = item !== 'sniper';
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
        r3d.triggerEmote('wave');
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
          // Selecting a firearm automatically invites the player into immersive First-Person View!
          if ((slot === 'sniper' || slot === 'rifle' || slot === 'pistol') && !r3d.isInFirstPerson()) {
            r3d.setFirstPerson(true);
          }
        });
      });
    }
    if (scopeToggleBtn) {
      scopeToggleBtn.addEventListener('click', () => {
        scopeToggleBtn.blur();
        r3d.toggleSniperScope();
      });
    }
    if (fireWeaponBtn) {
      fireWeaponBtn.addEventListener('click', () => {
        fireWeaponBtn.blur();
        r3d.fireActiveWeapon();
      });
    }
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
      if (scopeRangeLabel && scene3d.isSniperScoped()) {
        const m = scene3d.getAimRangeMeters();
        scopeRangeLabel.textContent = m > 0 ? `🎯 锁定目标：${m} m` : '测距：自由瞄准中';
      }
    }

    engine.update(dt);
    renderer.render(dt);

    uiAccum += dt;
    if (uiAccum >= 0.2) {
      uiAccum = 0;
      ui.tickRenderPanel();
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
