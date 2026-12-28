import * as THREE from 'three';
import { litAll } from './bake';
import { at, Batch, paint } from './paint';

const WOOD = '#8a4e24', WOOD_DARK = '#5c3014', STEEL = '#3a3e44', STEEL_WORN = '#24272c', BAND = '#6a4a2c';

/**
 * Vintage wood-and-steel assault rifle in the warrior's bind space, on the rifle.R bone.
 * Shorter than the single-shot rifle, with a wooden stock, handguard and a curved box magazine.
 */
export function assaultRifle() {
  const b = new Batch(), x = -0.431;
  b.box(0.046, 0.09, 0.24, WOOD, x, 0.79, -0.18);
  b.box(0.05, 0.115, 0.055, WOOD_DARK, x, 0.772, -0.318);
  b.box(0.04, 0.02, 0.056, STEEL_WORN, x, 0.832, -0.3);
  b.box(0.034, 0.1, 0.042, WOOD, x, 0.748, 0.016, 0, 0.45);
  b.box(0.04, 0.058, 0.22, STEEL, x, 0.85, 0.1);
  b.box(0.03, 0.014, 0.18, STEEL_WORN, x, 0.884, 0.09);
  b.box(0.012, 0.032, 0.014, STEEL, x, 0.9, 0.03);
  b.box(0.038, 0.052, 0.26, WOOD, x, 0.844, 0.34);
  b.box(0.042, 0.056, 0.02, BAND, x, 0.844, 0.22);
  b.box(0.042, 0.056, 0.02, BAND, x, 0.844, 0.46);
  b.add(new THREE.CylinderGeometry(0.012, 0.014, 0.34, 8), STEEL_WORN, at(x, 0.858, 0.64, Math.PI / 2));
  b.add(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 8), STEEL, at(x, 0.858, 0.82, Math.PI / 2));
  b.box(0.01, 0.03, 0.012, STEEL, x, 0.882, 0.8);
  b.box(0.02, 0.012, 0.055, STEEL_WORN, x, 0.812, 0.08);
  for (let i = 0; i < 7; i++) {
    const t = i / 6, y = 0.808 - t * 0.17, z = 0.11 + t * t * 0.085;
    b.box(0.024, 0.034, 0.03, i % 2 ? STEEL : STEEL_WORN, x, y, z, 0, 0.2 + t * 0.42);
  }
  const mesh = b.mesh(paint({ size: 0.07, hue: 0.18, tone: 0.38, metal: 0.22, rough: 0.58 }));
  mesh.name = 'Assault';
  litAll(mesh);
  return mesh;
}
