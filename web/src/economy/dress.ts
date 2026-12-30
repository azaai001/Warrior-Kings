import * as THREE from 'three';
import { lookOf, type Look } from './catalog';
import { useEconomy } from './store';

export function currentLook(): Look { const look = lookOf(useEconomy.getState().wallet.equipped); (globalThis as { __wkAda?: string }).__wkAda = look.ada; return look; }

export function tintMaterial(src: THREE.Material, color: string, metal?: number) {
  const m = (src as THREE.MeshStandardMaterial).clone();
  if ('color' in m && m.color) m.color.set(color);
  if (metal !== undefined && 'metalness' in m) m.metalness = metal;
  return m;
}

export function paintMark(color: string) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.018, 0.02), new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
  m.position.set(0, 1.72, 0.11); m.castShadow = false; return m;
}

export function bannerCloth(colors: [string, string]) {
  const g = new THREE.PlaneGeometry(0.28, 0.46, 4, 6);
  const c = document.createElement('canvas'); c.width = 64; c.height = 96;
  const ctx = c.getContext('2d')!; ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, 64, 96); ctx.fillStyle = colors[1]; ctx.fillRect(8, 18, 48, 10); ctx.fillRect(26, 36, 12, 40);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.9 }));
  mesh.position.set(0.02, 1.28, -0.22); mesh.rotation.y = Math.PI; return mesh;
}

export function dressRoot(root: THREE.Object3D, look: Look, hero: boolean) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh || !mesh.material) return;
    const name = `${mesh.name} ${mesh.parent?.name ?? ''}`.toLowerCase();
    if (hero && (name.includes('warrior') || name.includes('plate') || mesh.type === 'SkinnedMesh')) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = mats.map((m) => tintMaterial(m, look.armor, look.metal));
      if (!Array.isArray(mesh.material) || mats.length === 1) mesh.material = (mesh.material as THREE.Material[])[0] ?? mesh.material;
    }
    if (name.includes('ada') || name === 'ada') {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mesh.material = mats.map((m) => tintMaterial(m, look.ada, 0.85));
    }
    if (name.includes('eben')) {
      mesh.traverse((q) => { const b = q as THREE.Mesh; if (b.isMesh && b.material) b.material = tintMaterial(b.material as THREE.Material, look.eben, 0.7); });
    }
  });
  if (hero && look.paint) root.add(paintMark(look.paint));
  if (hero && look.banner) root.add(bannerCloth(look.banner));
}
