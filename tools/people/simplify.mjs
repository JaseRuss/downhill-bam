// Levels of detail for build.py: reads meshes, writes index lists. `node simplify.mjs <meshoptimizer dir> <in.json> <out.json>`
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [, , lib, inp, out] = process.argv;
const { MeshoptSimplifier: S } = await import(pathToFileURL(`${lib}/meshopt_simplifier.js`).href);
await S.ready;
const f32 = (b) => { const u = Buffer.from(b, 'base64'); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); };
const u32 = (b) => { const u = Buffer.from(b, 'base64'); return new Uint32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); };
const res = {};
for (const [name, m] of Object.entries(JSON.parse(readFileSync(inp, 'utf8')))) {
  const pos = f32(m.pos), at = f32(m.attr), idx = u32(m.idx), w = m.weights, lock = m.lock ? Uint8Array.from(Buffer.from(m.lock, 'base64')) : null;
  res[name] = m.targets.map((t) => {
    let [i, e] = S.simplifyWithAttributes(idx, pos, 3, at, w.length, w, lock, Math.min(t * 3, idx.length), 0.5, m.flags ?? []);
    if (i.length > t * 3 * 1.35) { const r = S.simplifySloppy(idx, pos, 3, lock, t * 3, 0.5); if (m.sloppy && r[0].length) [i, e] = r; }
    return { err: e, idx: Buffer.from(new Uint32Array(i).buffer).toString('base64') };
  });
}
writeFileSync(out, JSON.stringify(res));
