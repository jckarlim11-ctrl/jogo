import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/**
 * Serializes a Three.js Object3D hierarchy into an in-memory binary GLB ArrayBuffer
 * using Three.js's official GLTFExporter.
 */
export async function exportObjectToGLB(object: THREE.Object3D): Promise<ArrayBuffer> {
  const exporter = new GLTFExporter();
  return new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      object,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          const encoded = new TextEncoder().encode(json);
          resolve(encoded.buffer);
        }
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

/**
 * Parses a binary GLB ArrayBuffer using Three.js's official GLTFLoader.
 */
export async function loadObjectFromGLB(buffer: ArrayBuffer): Promise<THREE.Group> {
  const loader = new GLTFLoader();
  return new Promise<THREE.Group>((resolve, reject) => {
    loader.parse(
      buffer,
      '',
      (gltf) => resolve(gltf.scene),
      (err) => reject(err)
    );
  });
}

/**
 * Validates and round-trips a procedural 3D asset through binary GLB format
 * (GLTFExporter -> GLTFLoader) so hero models can be exchanged in standard GLB format.
 * Falls back cleanly to the procedural Object3D when Blob/FileReader is unavailable.
 */
export async function roundtripAsGLB(
  proceduralGroup: THREE.Group,
  enableShadows: boolean
): Promise<{ group: THREE.Group; usedGLB: boolean; byteLength: number }> {
  if (typeof FileReader === 'undefined' || typeof Blob === 'undefined') {
    return { group: proceduralGroup, usedGLB: false, byteLength: 0 };
  }
  try {
    const buffer = await exportObjectToGLB(proceduralGroup);
    const loaded = await loadObjectFromGLB(buffer);
    loaded.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        obj.castShadow = enableShadows;
        obj.receiveShadow = enableShadows;
      }
    });
    return { group: loaded, usedGLB: true, byteLength: buffer.byteLength };
  } catch {
    return { group: proceduralGroup, usedGLB: false, byteLength: 0 };
  }
}
