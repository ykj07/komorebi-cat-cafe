import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

const loader = new GLTFLoader();
const cache = new Map<string, Promise<GLTF>>();

/**
 * Loads and caches a CC0 GLB asset from `./models/<filename>`.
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

/**
 * Clones a loaded GLTF scene (preserving skinning/bones via SkeletonUtils.clone),
 * normalizes its bounding box so max dimension (or height) equals `targetSize`,
 * optionally aligns its bottom cleanly at `y = 0`, and enables shadows.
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
  },
): Promise<NormalizedGLTFInstance> {
  const gltf = await loadCachedGLTF(filename);
  const cloned = SkeletonUtils.clone(gltf.scene);
  cloned.updateMatrixWorld(true);

  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let scale = 1;
  if (options.targetHeight && size.y > 0.0001) {
    scale = options.targetHeight / size.y;
  } else if (options.targetMaxDim) {
    const maxD = Math.max(size.x, size.y, size.z);
    if (maxD > 0.0001) scale = options.targetMaxDim / maxD;
  }

  cloned.scale.multiplyScalar(scale);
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
      // Soften overly shiny PBR materials slightly to fit our warm sunlit Ghibli palette
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m && 'roughness' in m && typeof (m as THREE.MeshStandardMaterial).roughness === 'number') {
          const std = m as THREE.MeshStandardMaterial;
          std.roughness = Math.max(0.45, Math.min(0.92, std.roughness));
        }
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
