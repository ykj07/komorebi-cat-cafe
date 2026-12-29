import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<GLTF>>();

/**
 * Loads and caches a CC0 / MIT GLB asset from `./models/<filename>`.
 * Gracefully rejects if offline/missing so procedural fallbacks remain intact.
 */
export function loadCachedGLTF(filename: string): Promise<GLTF> {
  let promise = cache.get(filename);
  if (!promise) {
    promise = new Promise<GLTF>((resolve, reject) => {
      loader.load(
        `./models/${filename}`,
        (gltf) => resolve(gltf),
        undefined,
        (err) => reject(err),
      );
    });
    cache.set(filename, promise);
  }
  return promise;
}

export interface NormalizedGLTFInstance {
  root: THREE.Group;
  mixer: THREE.AnimationMixer | null;
  clips: THREE.AnimationClip[];
}

function enhancePbrMaterial(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (!std || !('roughness' in std)) return;

  // Sharpen embedded PBR textures with anisotropic filtering
  for (const tex of [std.map, std.normalMap, std.roughnessMap, std.metalnessMap]) {
    if (tex) {
      tex.anisotropy = 4;
      tex.needsUpdate = true;
    }
  }

  // Upgrade Blender-authored FPS weapon PBR materials (awp_hd.glb / ak47_hd.glb)
  const name = (std.name || '').toLowerCase();
  if (name.includes('gun_steel') || name.includes('steel')) {
    std.metalness = 0.42;
    std.roughness = 0.32;
  } else if (name.includes('scope_glass')) {
    std.metalness = 0.35;
    std.roughness = 0.12;
    std.color.set('#5fd4ff');
    std.emissive.set('#1e7ca8');
    std.emissiveIntensity = 0.5;
  } else if (name.includes('awp_green')) {
    std.metalness = 0.08;
    std.roughness = 0.55;
  } else if (name.includes('gun_wood') || name.includes('bakelite')) {
    std.metalness = 0.04;
    std.roughness = 0.48;
  } else if (name.includes('glove')) {
    std.metalness = 0.02;
    std.roughness = 0.72;
  } else if (!std.map && !std.roughnessMap) {
    std.roughness = Math.max(0.42, Math.min(0.9, std.roughness));
  }
}

/**
 * Clones a loaded GLTF scene (preserving skinning/bones via SkeletonUtils.clone),
 * normalizes its bounding box so targetHeight or targetMaxDim matches exact world units,
 * aligns its bottom cleanly at y = 0, sharpens PBR maps, and enables shadows.
 */
export async function instantiateNormalizedGLB(
  filename: string,
  options: {
    targetHeight?: number;
    targetMaxDim?: number;
    groundAtZero?: boolean;
    centerXZ?: boolean;
    castShadow?: boolean;
    receiveShadow?: boolean;
    rotY?: number;
  },
): Promise<NormalizedGLTFInstance> {
  const gltf = await loadCachedGLTF(filename);
  const cloned = SkeletonUtils.clone(gltf.scene);
  cloned.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  box.getSize(size);

  let scale = 1;
  if (options.targetHeight && size.y > 0.0001) {
    scale = options.targetHeight / size.y;
  } else if (options.targetMaxDim) {
    const maxD = Math.max(size.x, size.y, size.z);
    if (maxD > 0.0001) scale = options.targetMaxDim / maxD;
  }

  cloned.scale.multiplyScalar(scale);
  if (options.rotY) {
    cloned.rotation.y += options.rotY;
  }
  cloned.updateMatrixWorld(true);

  const scaledBox = new THREE.Box3().setFromObject(cloned);
  const scaledCenter = new THREE.Vector3();
  scaledBox.getCenter(scaledCenter);

  if (options.centerXZ !== false) {
    cloned.position.x -= scaledCenter.x;
    cloned.position.z -= scaledCenter.z;
  }
  if (options.groundAtZero !== false) {
    cloned.position.y -= scaledBox.min.y;
  }

  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = options.castShadow ?? true;
      mesh.receiveShadow = options.receiveShadow ?? true;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        enhancePbrMaterial(m);
      }
    }
  });

  const root = new THREE.Group();
  root.add(cloned);

  let mixer: THREE.AnimationMixer | null = null;
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(cloned);
  }

  return {
    root,
    mixer,
    clips: gltf.animations ?? [],
  };
}

/**
 * Loads a high-poly PBR GLB model into `targetParent` and hides all `fallbackNodes`
 * seamlessly once the model is ready (preserving instant display + offline fallback).
 */
export function swapWithHighPolyGLB(
  targetParent: THREE.Object3D,
  fallbackNodes: THREE.Object3D[],
  filename: string,
  options: Parameters<typeof instantiateNormalizedGLB>[1],
  onLoaded?: (inst: NormalizedGLTFInstance) => void,
): void {
  void instantiateNormalizedGLB(filename, options)
    .then((inst) => {
      for (const fb of fallbackNodes) {
        fb.visible = false;
      }
      targetParent.add(inst.root);
      onLoaded?.(inst);
    })
    .catch(() => {
      // Keep procedural fallback cleanly visible if offline without ./models/
    });
}

/** Finds an animation clip by fuzzy case-insensitive substring (e.g. 'Walk', 'Idle', 'Swimming') */
export function findClip(clips: THREE.AnimationClip[], keyword: string): THREE.AnimationClip | null {
  const kw = keyword.toLowerCase();
  return (
    clips.find((c) => c.name.toLowerCase() === kw) ??
    clips.find((c) => c.name.toLowerCase().endsWith(`|${kw}`)) ??
    clips.find((c) => c.name.toLowerCase().includes(kw)) ??
    null
  );
}
