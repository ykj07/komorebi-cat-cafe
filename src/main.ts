import './styles/main.css';
import { CanvasRenderer } from './canvas/renderer.ts';
import { AudioEngine } from './engine/audio.ts';
import { GameEngine } from './engine/game.ts';
import { Scene3DRenderer, type NearbyPrompt } from './scene3d/renderer3d.ts';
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
  const nearbyBtn = document.getElementById('btn-nearby-action') as HTMLButtonElement | null;
  const nearbyLabel = document.getElementById('nearby-action-label');
  const hintBar = document.getElementById('stage-hint-bar');
  const joyBase = document.getElementById('virtual-joystick');
  const joyKnob = document.getElementById('joystick-knob');
  const joystick = joyBase && joyKnob ? new VirtualJoystick(joyBase, joyKnob) : null;

  const fishing = new FishingController(engine, () => {
    scene3d?.spawnFishingSplash();
  });

  const handlePromptChange = (prompt: NearbyPrompt | null) => {
    if (!nearbyBtn || !nearbyLabel) return;
    if (prompt && !fishing.isOpen()) {
      nearbyLabel.textContent = prompt.label;
      nearbyBtn.hidden = false;
    } else {
      nearbyBtn.hidden = true;
    }
  };

  const handleFpvChange = (isFpv: boolean) => {
    if (fpvBtn && fpvLabel) {
      fpvBtn.classList.toggle('is-fpv-active', isFpv);
      fpvLabel.textContent = isFpv ? '退出第一视角 (V)' : '第一视角 (V)';
    }
    if (hintBar) {
      hintBar.innerHTML = isFpv
        ? '<span>👁️ 第一视角漫步</span><span>🕹️ 摇杆 / WASD + Shift 疾跑</span><span>🖱️ 拖拽环顾四周</span><span>⌨️ V / ESC 切回第三视角</span>'
        : '<span>🕹️ 摇杆 / WASD 走位</span><span>⚡ Shift 疾跑</span><span>🎣 码头垂钓 · 🍄 采集特调</span><span>📖 右上角手账</span>';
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
      () => fishing.open(),
    );
    renderer = r3d;
    scene3d = r3d;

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
    if (nearbyBtn) {
      nearbyBtn.addEventListener('click', () => {
        nearbyBtn.blur();
        r3d.triggerNearbyInteraction();
      });
    }
  } catch {
    renderer = new CanvasRenderer(canvas, engine);
    if (camBtn) camBtn.hidden = true;
    if (fpvBtn) fpvBtn.hidden = true;
    if (sprintBtn) sprintBtn.hidden = true;
    if (nearbyBtn) nearbyBtn.hidden = true;
    if (joyBase) joyBase.hidden = true;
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

    if (scene3d) {
      if (joystick) {
        const v = joystick.getVector();
        scene3d.setJoystickInput(v.x, v.y);
      }
      scene3d.setFishingVisualState(fishing.getVisualState());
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
