/**
 * Bruits deterministes de la generation procedurale (graine, coordonnees continues) : aucun
 * Math.random. Partages par le generateur de la Survie (proceduralSurvival.ts), son relief
 * (proceduralRelief.ts) et ses couloirs (proceduralPaths.ts). Deplaces tels quels de
 * proceduralSurvival.ts le 2026-11-18 (memes valeurs).
 */

/** Hachage d'une case (graine, x, z) dans [0 ; 1[. */
export function hash2(seed: number, x: number, z: number): number {
  let h = (seed ^ Math.imul(x | 0, 374761393) ^ Math.imul(z | 0, 668265263)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Bruit de valeur lisse, deterministe. */
export function valueNoise(seed: number, x: number, z: number): number {
  const x0 = Math.floor(x), z0 = Math.floor(z);
  const fx = x - x0, fz = z - z0;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash2(seed, x0, z0), b = hash2(seed, x0 + 1, z0), c = hash2(seed, x0, z0 + 1), d = hash2(seed, x0 + 1, z0 + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

/** Deux octaves de bruit de valeur. */
export function fbm(seed: number, x: number, z: number): number {
  return 0.65 * valueNoise(seed, x, z) + 0.35 * valueNoise(seed + 101, x * 2.1, z * 2.1);
}

/** Transition douce de 0 (t <= a) a 1 (t >= b). */
export function smoothstep(a: number, b: number, t: number): number {
  const u = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

/** Valeurs aux rangs `fs` (0..1) d'un echantillon (une copie triee, deterministe). */
export function quantiles(values: Float32Array | number[], fs: readonly number[]): number[] {
  if (values.length === 0) return fs.map(() => 0);
  const sorted = Float32Array.from(values).sort();
  return fs.map((f) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(f * sorted.length)))]!);
}
