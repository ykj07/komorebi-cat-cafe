import * as THREE from 'three';

interface ActiveVfx {
  obj: THREE.Object3D;
  life: number;
  maxLife: number;
  update: (p: number, dt: number) => void;
}

export class SkillVfxSystem {
  public readonly group = new THREE.Group();
  private effects: ActiveVfx[] = [];

  private addEffect(obj: THREE.Object3D, maxLife: number, update: (p: number, dt: number) => void): void {
    this.group.add(obj);
    this.effects.push({ obj, life: 0, maxLife, update });
  }

  /** Q: Wind Dash expanding sonic wind ring */
  public spawnDashRing(pos: THREE.Vector3, yaw: number): void {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + 1.0, pos.z);
    g.rotation.y = yaw;

    const ringMat = new THREE.MeshBasicMaterial({
      color: '#5cf2ff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.72, 24), ringMat);
    g.add(ring);

    const coneMat = new THREE.MeshBasicMaterial({
      color: '#c4fbff',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.8, 14, 1, true), coneMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = -1.2;
    g.add(cone);

    this.addEffect(g, 0.45, (p) => {
      const s = 0.7 + p * 2.4;
      ring.scale.setScalar(s);
      ringMat.opacity = (1 - p) * 0.85;
      coneMat.opacity = (1 - p) * 0.42;
      cone.scale.set(1 + p * 0.6, 1 + p * 0.9, 1 + p * 0.6);
    });
  }

  /** C: Whirlwind Blade Storm 360° spinning vortex */
  public spawnWhirlwind(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + 0.35, pos.z);

    const mats: THREE.MeshBasicMaterial[] = [];
    const colors = ['#ff68b4', '#5ce8ff', '#ffe066'];
    for (let i = 0; i < 3; i++) {
      const m = new THREE.MeshBasicMaterial({
        color: colors[i],
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      mats.push(m);
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.1 + i * 0.4, 2.2 + i * 0.65, 28, 1, 0, Math.PI * 1.45),
        m,
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.25 + i * 0.48;
      ring.rotation.z = i * 2.1;
      g.add(ring);
    }

    const cylMat = new THREE.MeshBasicMaterial({
      color: '#ff99d6',
      transparent: true,
      opacity: 0.3,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 1.4, 2.3, 20, 1, true), cylMat);
    cyl.position.y = 1.15;
    g.add(cyl);

    this.addEffect(g, 0.72, (p, dt) => {
      g.rotation.y += dt * 16;
      const s = 0.55 + p * 2.25;
      g.scale.set(s, 0.85 + p * 0.4, s);
      const fade = p < 0.2 ? p / 0.2 : 1 - (p - 0.2) / 0.8;
      for (const m of mats) m.opacity = fade * 0.85;
      cylMat.opacity = fade * 0.32;
    });
  }

  /** X: Forest Healing Nova warm emerald-gold pillar + rising halos */
  public spawnHealNova(pos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.set(pos.x, pos.y + 0.08, pos.z);

    const pillarMat = new THREE.MeshBasicMaterial({
      color: '#63f59b',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.95, 5.2, 22, 1, true), pillarMat);
    pillar.position.y = 2.6;
    g.add(pillar);

    const ring1Mat = new THREE.MeshBasicMaterial({
      color: '#ffe478',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    const ring1 = new THREE.Mesh(new THREE.RingGeometry(1.5, 2.05, 28), ring1Mat);
    ring1.rotation.x = -Math.PI / 2;
    g.add(ring1);

    const ring2Mat = new THREE.MeshBasicMaterial({
      color: '#88ffb6',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
    });
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.35, 24), ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    g.add(ring2);

    this.addEffect(g, 1.15, (p, dt) => {
      g.rotation.y += dt * 3.5;
      ring1.position.y = p * 3.6;
      ring1.scale.setScalar(1 + p * 0.9);
      ring2.position.y = p * 2.4;
      ring2.scale.setScalar(1 + p * 1.4);
      const fade = 1 - p;
      pillarMat.opacity = fade * 0.42;
      ring1Mat.opacity = fade * 0.88;
      ring2Mat.opacity = fade * 0.8;
    });
  }

  /** Z: Thunderstorm sky-to-ground jagged 3D lightning bolt + shockwave */
  public spawnLightningBolt(targetPos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.set(targetPos.x, targetPos.y, targetPos.z);

    // Build jagged vertical bolt segments
    const pts: THREE.Vector3[] = [];
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const jitter = i === 0 || i === segs ? 0 : 0.85;
      pts.push(
        new THREE.Vector3(
          (Math.random() - 0.5) * jitter,
          t * 16.0,
          (Math.random() - 0.5) * jitter,
        ),
      );
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const boltMat = new THREE.MeshBasicMaterial({
      color: '#fff59d',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const bolt = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.22, 6, false), boltMat);
    g.add(bolt);

    const glowMat = new THREE.MeshBasicMaterial({
      color: '#52d6ff',
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const glow = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.52, 6, false), glowMat);
    g.add(glow);

    const shockMat = new THREE.MeshBasicMaterial({
      color: '#ffd94a',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const shock = new THREE.Mesh(new THREE.RingGeometry(0.6, 1.4, 24), shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.y = 0.14;
    g.add(shock);

    this.addEffect(g, 0.58, (p) => {
      const flicker = p < 0.35 ? 1 : (1 - p) / 0.65;
      boltMat.opacity = flicker;
      glowMat.opacity = flicker * 0.48;
      shock.scale.setScalar(0.8 + p * 3.4);
      shockMat.opacity = (1 - p) * 0.92;
    });
  }

  /** T: Meteor Cataclysm — blazing meteor plunges from sky into 10m molten shockwave! */
  public spawnMeteorImpact(targetPos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.set(targetPos.x, targetPos.y, targetPos.z);

    const meteorMat = new THREE.MeshBasicMaterial({
      color: '#ff6a22',
      transparent: true,
      opacity: 0.96,
    });
    const meteor = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 1), meteorMat);
    meteor.position.set(5.5, 22, 4.0);
    g.add(meteor);

    const tailMat = new THREE.MeshBasicMaterial({
      color: '#ffd24a',
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const tail = new THREE.Mesh(new THREE.ConeGeometry(1.6, 8.5, 12, 1, true), tailMat);
    tail.position.set(0, 4.2, 0);
    meteor.add(tail);

    const shockMat = new THREE.MeshBasicMaterial({
      color: '#ff521c',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const shock = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.8, 32), shockMat);
    shock.rotation.x = -Math.PI / 2;
    shock.position.y = 0.22;
    g.add(shock);

    const coreMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const core = new THREE.Mesh(new THREE.SphereGeometry(2.2, 16, 12), coreMat);
    core.position.y = 1.0;
    g.add(core);

    this.addEffect(g, 1.05, (p, dt) => {
      if (p < 0.36) {
        const f = p / 0.36;
        meteor.position.set(5.5 * (1 - f), 22 * (1 - f) + 0.9, 4.0 * (1 - f));
        meteor.rotation.x += dt * 9;
        meteor.rotation.z += dt * 7;
      } else {
        const e = (p - 0.36) / 0.64;
        meteor.visible = false;
        shock.scale.setScalar(0.8 + e * 4.4);
        shockMat.opacity = (1 - e) * 0.92;
        core.scale.setScalar(0.6 + e * 3.1);
        coreMat.opacity = (1 - e) * 0.65;
      }
    });
  }

  /** U: Phantom Blade Domain — 12 glowing hovering spirit swords orbiting and firing outward! */
  public spawnBladeDomain(centerPos: THREE.Vector3): void {
    const g = new THREE.Group();
    g.position.set(centerPos.x, centerPos.y + 1.4, centerPos.z);

    const swordMat = new THREE.MeshBasicMaterial({
      color: '#66f5ff',
      transparent: true,
      opacity: 0.95,
    });
    const guardMat = new THREE.MeshBasicMaterial({
      color: '#ffe066',
      transparent: true,
      opacity: 0.95,
    });
    const swords: THREE.Group[] = [];
    for (let i = 0; i < 12; i++) {
      const sg = new THREE.Group();
      const ang = (Math.PI * 2 * i) / 12;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.14, 1.85, 4), swordMat);
      blade.rotation.x = Math.PI / 2;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.08), guardMat);
      guard.position.z = -0.75;
      sg.add(blade, guard);
      sg.position.set(Math.sin(ang) * 3.2, Math.sin(i * 1.4) * 0.45, Math.cos(ang) * 3.2);
      sg.rotation.y = ang;
      g.add(sg);
      swords.push(sg);
    }

    const auraMat = new THREE.MeshBasicMaterial({
      color: '#52e8ff',
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(new THREE.RingGeometry(2.8, 3.6, 36), auraMat);
    aura.rotation.x = -Math.PI / 2;
    aura.position.y = -1.2;
    g.add(aura);

    this.addEffect(g, 1.25, (p, dt) => {
      if (p < 0.45) {
        g.rotation.y += dt * 7.5;
        aura.scale.setScalar(0.85 + p * 0.8);
      } else {
        const launch = (p - 0.45) / 0.55;
        g.rotation.y += dt * 2.2;
        for (let i = 0; i < swords.length; i++) {
          const ang = (Math.PI * 2 * i) / 12;
          const dist = 3.2 + launch * 20.0;
          swords[i].position.set(Math.sin(ang) * dist, Math.sin(i * 1.4) * 0.45, Math.cos(ang) * dist);
        }
        swordMat.opacity = (1 - launch) * 0.95;
        guardMat.opacity = (1 - launch) * 0.95;
        auraMat.opacity = (1 - launch) * 0.7;
      }
    });
  }

  /** Soft glowing ground ring for Dance / Meditate / Bow character actions */
  public spawnActionRing(pos: THREE.Vector3, color: string, duration = 1.2): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.05, 28), mat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pos.x, pos.y + 0.12, pos.z);
    this.addEffect(ring, duration, (p) => {
      ring.scale.setScalar(0.85 + p * 1.15);
      mat.opacity = (1 - p) * 0.75;
    });
  }

  public update(dt: number): void {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i];
      fx.life += dt;
      const p = Math.min(1, fx.life / fx.maxLife);
      fx.update(p, dt);
      if (fx.life >= fx.maxLife) {
        this.group.remove(fx.obj);
        this.effects.splice(i, 1);
      }
    }
  }
}
