// Run the same simulated putts through both engines. Usage: node tests/compare.mjs [name filter]
import { run, TRUTH } from './scene.mjs';
import { current, loadOpenCv } from '../engine.js';

export const CASES = {
  plain: {}, left: { side: -1 }, open: { face: 3, path: -2, ballDir: 2 }, closed: { face: -4, path: -1, ballDir: -3 },
  straight: { face: 0, path: 0, ballDir: 0 }, slow: { back: 0.95, down: 0.47, ballSpeed: 0.9 }, fast: { ballSpeed: 2.6, back: 0.65, down: 0.3 },
  noisy: { noise: 14 }, flicker: { light: 0.06 }, drops: { drop: 0.15 }, noshaft: { shaft: false }, cross: { cross: true }
};
const engines = [current, await loadOpenCv()];
const names = Object.keys(CASES).filter(n => !process.argv[2] || n.includes(process.argv[2]));
const totals = engines.map(() => ({ ok: 0, face: [], path: [], ballDir: [], ballSpeed: [], ms: 0, frames: 0 }));
for (const name of names) {
  for (const [i, e] of engines.entries()) {
    const o = { ...TRUTH, ...CASES[name] };
    let r, sum = totals[i];
    try { r = run(e, o); } catch (err) { console.log(name.padEnd(9), e.name.padEnd(8), 'CRASH', err?.stack || err); continue; }
    sum.ms += r.ms; sum.frames += r.frames;
    if (!r.putt) { console.log(name.padEnd(9), e.name.padEnd(8), 'no putt:', r.states.slice(-4).join(' > ')); continue; }
    sum.ok++;
    const cells = ['face', 'path', 'ballDir', 'ballSpeed'].map(k => { sum[k].push(Math.abs(r.putt[k] - o[k])); return `${k} ${(r.putt[k] - o[k]).toFixed(2)}`; });
    console.log(name.padEnd(9), e.name.padEnd(8), 'error:', cells.join('  '), ` back ${r.putt.back.toFixed(2)}/${o.back} down ${r.putt.down.toFixed(2)}/${o.down}`);
  }
}
const mean = a => a.length ? (a.reduce((p, q) => p + q, 0) / a.length).toFixed(2) : '-';
for (const [i, e] of engines.entries()) {
  const s = totals[i];
  console.log(`${e.name}: measured ${s.ok}/${names.length}; mean error face ${mean(s.face)}°, path ${mean(s.path)}°, ball direction ${mean(s.ballDir)}°, speed ${mean(s.ballSpeed)} m/s; ${(s.ms / s.frames).toFixed(1)} ms a frame`);
}
