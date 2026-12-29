import * as THREE from 'three';
import { getGroundHeight, OUTER_ISLAND, resolveBoatCollision, resolveWorldCollision } from './collision.ts';
import { instantiateNormalizedGLB } from './glbLoader.ts';

export type VehicleKind = 'none' | 'boat' | 'car';

export interface VehicleState {
  kind: 'boat' | 'car';
  label: string;
  icon: string;
  group: THREE.Group;
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = +Z (south), Math.PI = -Z (north)
  speed: number;
  beaconRing: THREE.Mesh;
}

export interface VehicleSystem {
  group: THREE.Group;
  boat: VehicleState;
  car: VehicleState;
  /** Returns nearest boardable vehicle within range, or null */
  getNearbyVehicle(px: number, pz: number): 'boat' | 'car' | null;
  /** Call boat cleanly to whichever dock (main pier or outer island jetty) the player is near */
  summonBoatToDock(px: number, pz: number): void;
  /** Drive the currently occupied vehicle with throttle (-1..1) and steer (-1..1) */
  drive(
    active: 'boat' | 'car',
    throttle: number,
    steer: number,
    dt: number,
    engineLevel: number,
  ): { x: number; y: number; z: number; heading: number; speed: number };
  /** Safe disembark position for a vehicle */
  getDisembarkPos(active: 'boat' | 'car'): { x: number; z: number; note: string };
  update(elapsed: number, dt: number, active: VehicleKind): void;
}

function createBeaconRing(color: string, radius: number): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.82, radius, 28),
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  return ring;
}

export function createVehicleSystem(): VehicleSystem {
  const group = new THREE.Group();

  // --- 1. Fishing Motorboat (渔力快艇) moored beside the Ocean Fishing Pier ---
  const boatGroup = new THREE.Group();
  boatGroup.position.set(5.4, 0.12, 43.2);
  group.add(boatGroup);

  const boatBeacon = createBeaconRing('#5ce1ff', 3.1);
  boatBeacon.position.set(0, 0.08, 0);
  boatGroup.add(boatBeacon);

  // Twin trailing ocean foam wake meshes behind stern
  const wakeMat = new THREE.MeshBasicMaterial({
    color: '#e8fbff',
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const wakeLeft = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 5.2), wakeMat);
  wakeLeft.rotation.x = -Math.PI / 2;
  wakeLeft.position.set(-0.85, 0.06, -4.6);
  wakeLeft.rotation.z = 0.14;
  boatGroup.add(wakeLeft);

  const wakeRight = new THREE.Mesh(new THREE.PlaneGeometry(0.85, 5.2), wakeMat);
  wakeRight.rotation.x = -Math.PI / 2;
  wakeRight.position.set(0.85, 0.06, -4.6);
  wakeRight.rotation.z = -0.14;
  boatGroup.add(wakeRight);

  const boatModelWrap = new THREE.Group();
  boatGroup.add(boatModelWrap);

  void instantiateNormalizedGLB('fishing_boat_hd.glb', {
    targetMaxDim: 5.9,
    groundAtZero: true,
    centerXZ: true,
    castShadow: true,
    receiveShadow: true,
  })
    .then((inst) => {
      // Orient boat bow toward +Z (south / open sea)
      inst.root.position.y = -0.22;
      boatModelWrap.add(inst.root);
    })
    .catch(() => {
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(2.1, 0.8, 5.0),
        new THREE.MeshStandardMaterial({ color: '#f2f6fa', roughness: 0.4 }),
      );
      hull.position.y = 0.35;
      boatModelWrap.add(hull);
    });

  const boat: VehicleState = {
    kind: 'boat',
    label: '渔力快艇',
    icon: '🚤',
    group: boatGroup,
    x: 5.4,
    y: 0.12,
    z: 43.2,
    heading: 0, // facing south toward open sea & Outer Pirate Island!
    speed: 0,
    beaconRing: boatBeacon,
  };

  // --- 2. Island Off-Road Vehicle (海岛越野车) parked near the courtyard clearing ---
  const carGroup = new THREE.Group();
  carGroup.position.set(-8.8, 0.04, 10.6);
  group.add(carGroup);

  const carBeacon = createBeaconRing('#ffd966', 2.45);
  carBeacon.position.set(0, 0.08, 0);
  carGroup.add(carBeacon);

  const carModelWrap = new THREE.Group();
  carGroup.add(carModelWrap);

  void instantiateNormalizedGLB('island_car_hd.glb', {
    targetMaxDim: 4.35,
    groundAtZero: true,
    centerXZ: true,
    castShadow: true,
    receiveShadow: true,
  })
    .then((inst) => {
      carModelWrap.add(inst.root);
    })
    .catch(() => {
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(2.0, 1.15, 3.8),
        new THREE.MeshStandardMaterial({ color: '#e59246', roughness: 0.45 }),
      );
      body.position.y = 0.65;
      carModelWrap.add(body);
    });

  const car: VehicleState = {
    kind: 'car',
    label: '海岛越野车',
    icon: '🚗',
    group: carGroup,
    x: -8.8,
    y: 0.04,
    z: 10.6,
    heading: 0.25,
    speed: 0,
    beaconRing: carBeacon,
  };

  return {
    group,
    boat,
    car,

    getNearbyVehicle(px: number, pz: number): 'boat' | 'car' | null {
      const dBoat = Math.hypot(px - boat.x, pz - boat.z);
      const dCar = Math.hypot(px - car.x, pz - car.z);
      // Also allow boarding boat from anywhere on the Main Pier head or Outer Island Jetty
      const onMainPierHead = px >= -5.5 && px <= 3.0 && pz >= 38.5 && pz <= 45.2;
      const onOuterJetty =
        px >= OUTER_ISLAND.jettyMinX - 1.5 &&
        px <= OUTER_ISLAND.jettyMaxX + 1.5 &&
        pz >= OUTER_ISLAND.jettyMinZ - 1.5 &&
        pz <= OUTER_ISLAND.jettyMaxZ + 2.0;

      if (dBoat < 8.5 || (onMainPierHead && dBoat < 16) || (onOuterJetty && dBoat < 18)) {
        return 'boat';
      }
      if (dCar < 6.8) {
        return 'car';
      }
      return null;
    },

    summonBoatToDock(px: number, pz: number): void {
      if (pz > 78) {
        // Dock beside Outer Pirate Island north jetty
        boat.x = 5.4;
        boat.z = 96.2;
        boat.heading = Math.PI; // facing north back toward main island
      } else {
        // Dock beside Main Ocean Fishing Pier
        boat.x = 5.4;
        boat.z = 43.2;
        boat.heading = 0; // facing south out to sea
      }
      boat.speed = 0;
      boat.group.position.set(boat.x, boat.y, boat.z);
      boat.group.rotation.y = boat.heading;
      void px;
    },

    drive(
      active: 'boat' | 'car',
      throttle: number,
      steer: number,
      dt: number,
      engineLevel: number,
    ) {
      const v = active === 'boat' ? boat : car;
      const engineBoost = 1 + engineLevel * 0.3;

      if (active === 'boat') {
        const maxFwd = 12.2 * engineBoost;
        const maxRev = -5.5 * engineBoost;
        const targetSpeed = throttle >= 0 ? throttle * maxFwd : throttle * Math.abs(maxRev);
        const accel = throttle !== 0 ? 4.8 : 2.6;
        v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accel);
        if (Math.abs(v.speed) < 0.08 && throttle === 0) v.speed = 0;

        // Smooth rudder steering (responsive even at low speed so docking is effortless)
        const turnRate = 1.95 * (0.45 + 0.55 * Math.min(1, Math.abs(v.speed) / 6));
        const steerSign = v.speed < -0.5 ? -1 : 1;
        v.heading -= steer * turnRate * steerSign * dt;

        const nx = v.x + Math.sin(v.heading) * v.speed * dt;
        const nz = v.z + Math.cos(v.heading) * v.speed * dt;
        const res = resolveBoatCollision(nx, nz);
        v.x = res.x;
        v.z = res.z;
        v.y = 0.14;
      } else {
        const maxFwd = 13.8 * (1 + engineLevel * 0.18);
        const maxRev = -6.0;
        const targetSpeed = throttle >= 0 ? throttle * maxFwd : throttle * Math.abs(maxRev);
        const accel = throttle !== 0 ? 6.5 : 5.0;
        v.speed += (targetSpeed - v.speed) * Math.min(1, dt * accel);
        if (Math.abs(v.speed) < 0.08 && throttle === 0) v.speed = 0;

        const turnRate = 2.25 * (0.35 + 0.65 * Math.min(1, Math.abs(v.speed) / 5));
        const steerSign = v.speed < -0.5 ? -1 : 1;
        v.heading -= steer * turnRate * steerSign * dt;

        const nx = v.x + Math.sin(v.heading) * v.speed * dt;
        const nz = v.z + Math.cos(v.heading) * v.speed * dt;
        // Keep car strictly on main island land (z <= 30.6)
        const res = resolveWorldCollision(nx, Math.min(30.6, nz), 1.35, false);
        v.x = res.x;
        v.z = Math.min(30.6, res.z);
        v.y = getGroundHeight(v.x, v.z) + 0.02;
      }

      v.group.position.set(v.x, v.y, v.z);
      v.group.rotation.y = v.heading;
      return { x: v.x, y: v.y, z: v.z, heading: v.heading, speed: v.speed };
    },

    getDisembarkPos(active: 'boat' | 'car'): { x: number; z: number; note: string } {
      if (active === 'car') {
        const sideX = car.x + Math.cos(car.heading) * 2.2;
        const sideZ = car.z - Math.sin(car.heading) * 2.2;
        const safe = resolveWorldCollision(sideX, sideZ, 0.55, false);
        return { x: safe.x, z: safe.z, note: '已下车，越野车已停妥。' };
      }

      // Boat disembark: choose nearest shore / pier / Outer Pirate Island!
      const dOuter = Math.hypot(boat.x - OUTER_ISLAND.x, boat.z - OUTER_ISLAND.z);
      if (dOuter < 38 || boat.z > 82) {
        return {
          x: 0.0,
          z: 97.2,
          note: '🏴‍☠️ 已靠岸登上海盗宝藏岛！小心岛上的海盗与重甲骷髅！',
        };
      }
      return {
        x: -1.5,
        z: 42.6,
        note: '⚓ 快艇已靠泊海钓栈桥，安全上岸。',
      };
    },

    update(elapsed: number, dt: number, active: VehicleKind): void {
      // Gentle ocean wave bobbing & bow lift for the boat
      const boatSpeedNorm = Math.min(1, Math.abs(boat.speed) / 14);
      boat.group.position.set(
        boat.x,
        0.12 + Math.sin(elapsed * 2.1) * 0.09 + boatSpeedNorm * 0.12,
        boat.z,
      );
      boat.group.rotation.y = boat.heading;
      boatModelWrap.rotation.z = Math.sin(elapsed * 1.6) * 0.04;
      boatModelWrap.rotation.x = -boatSpeedNorm * 0.11 + Math.cos(elapsed * 1.3) * 0.025;

      // Wake foam opacity scales with boat speed
      wakeMat.opacity = boatSpeedNorm * 0.72;
      const wakeScale = 0.65 + boatSpeedNorm * 0.85 + Math.sin(elapsed * 12) * 0.06;
      wakeLeft.scale.set(1, wakeScale, 1);
      wakeRight.scale.set(1, wakeScale, 1);

      // Slow coast-down when unoccupied
      if (active !== 'boat' && Math.abs(boat.speed) > 0.01) {
        boat.speed *= Math.max(0, 1 - dt * 3);
      }
      if (active !== 'car' && Math.abs(car.speed) > 0.01) {
        car.speed *= Math.max(0, 1 - dt * 5);
      }

      // Subtle suspension bounce on car while moving
      const carMove = Math.min(1, Math.abs(car.speed) / 10);
      carModelWrap.position.y = Math.abs(Math.sin(elapsed * 14)) * 0.045 * carMove;
      car.group.position.set(car.x, car.y, car.z);
      car.group.rotation.y = car.heading;

      // Beacon pulse only when unoccupied
      boatBeacon.visible = active !== 'boat';
      carBeacon.visible = active !== 'car';
      const pulse = 0.94 + Math.sin(elapsed * 3.0) * 0.07;
      boatBeacon.scale.setScalar(pulse);
      carBeacon.scale.setScalar(pulse);
    },
  };
}
