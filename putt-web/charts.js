import { mean, sd, openClosed, leftRight, wouldDrop, score, consistency } from './metrics.js';

export const COLOURS = ['#2f6fbf', '#2e8b57', '#c0503e', '#2a8f99', '#8e4fa8', '#a8841c', '#c23a73', '#c8632a', '#6b55d6', '#5d8c25'];
export const colour = i => COLOURS[i % COLOURS.length];
const svg = (h, body) => `<svg viewBox="0 0 320 ${h}" font-size="10" fill="currentColor">${body}</svg>`;
const ln = (x1, y1, x2, y2, stroke, w = 1, extra = '') => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${w}" ${extra}/>`;
const txt = (x, y, s, anchor = 'middle') => `<text x="${x}" y="${y}" text-anchor="${anchor}">${s}</text>`;
const poly = (pts, stroke, w = 1.5, op = 1) => `<polyline points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${stroke}" stroke-width="${w}" opacity="${op}"/>`;
const bar = (label, v) => `<p>${label} <b>${v}</b></p><div class="bar"><i style="width:${v}%"></i></div>`;

function strip(values, ids, lo, hi, left, right) {
  const x = v => 10 + 300 * (Math.min(hi, Math.max(lo, v)) - lo) / (hi - lo);
  return svg(40, ln(10, 14, 310, 14, '#8884', 5) + ln(x(mean(values)), 4, x(mean(values)), 24, 'currentColor', 2) +
    values.map((v, i) => `<circle cx="${x(v)}" cy="14" r="4.5" fill="${colour(ids[i])}"/>`).join('') +
    txt(10, 36, left, 'start') + txt(310, 36, right, 'end'));
}

function impactDiagram(face, path, ballDir) {
  const k = 3, rad = d => d * k * Math.PI / 180;           // angles enlarged 3x; travel is left to right
  const arrow = (d, len, x0, style) => ln(x0, 60, x0 + len * Math.cos(rad(d)), 60 + len * Math.sin(rad(d)), 'currentColor', 2, style);
  return svg(120, ln(10, 60, 310, 60, '#8886', 1, 'stroke-dasharray="4 4"') +
    arrow(path, -110, 148, 'stroke-dasharray="6 4" opacity=".6"') + arrow(ballDir, 130, 172, '') +
    `<g transform="rotate(${face * k} 150 60)"><rect x="132" y="25" width="18" height="70" rx="4" fill="#9aa"/>${ln(150, 25, 150, 95, 'currentColor', 3)}</g>` +
    `<circle cx="163" cy="60" r="12" fill="#fff" stroke="#888"/>` + txt(10, 115, 'Angles enlarged 3×. Target to the right.', 'start'));
}

export function report(putts, ids, { hand, fmtV, fmtL }) {
  const col = k => putts.map(p => p[k]);
  const avg = k => mean(col(k));
  const card = (title, body) => `<div class="card"><h2>${title}</h2>${body}</div>`;
  const deg = v => `${Math.abs(v).toFixed(1)}°`;
  const scored = k => bar('Score', score(col(k))) + (putts.length > 1 ? bar('Consistency', consistency(col(k))) : '');
  const out = [];

  if (putts.length > 2) {
    const spread = [['face angle', sd(col('face')) / 1], ['path', sd(col('path')) / 1.5], ['start direction', sd(col('ballDir')) / 1], ['tempo', sd(col('tempo')) / 0.15]]
      .sort((a, b) => b[1] - a[1])[0][0];
    out.push(card('Practise next', `<p class="big">Repeat the same ${spread}</p><p>It varied most across these putts.</p>`));
  }

  out.push(card('Face at impact', impactDiagram(avg('face'), avg('path'), avg('ballDir')) +
    `<p class="big">${deg(avg('face'))} ${openClosed(avg('face'), hand)}</p><p>Path ${deg(avg('path'))} ${leftRight(avg('path'))}. Ball ${deg(avg('ballDir'))} ${leftRight(avg('ballDir'))}.</p>` +
    strip(col('face'), ids, -4, 4, 'left −4°', '+4° right') + scored('face')));

  // Path from above, one row per putt. Sideways movement enlarged 4x.
  const rows = putts.map((p, i) => {
    const y = 20 + i * 34, reach = Math.max(...putts.flatMap(q => q.trace.map(r => Math.abs(r.s))), 1), kx = 110 / reach;
    return ln(30, y, 270, y, '#8885', 1, 'stroke-dasharray="3 3"') + poly(p.trace.map(r => [150 + r.s * kx, y + r.l * kx * 4]), colour(ids[i]), 2.5) +
      `<circle cx="150" cy="${y}" r="2.5"/>` + txt(12, y + 4, ids[i] + 1) + txt(316, y + 4, `${p.path >= 0 ? '+' : ''}${p.path.toFixed(1)}°`, 'end');
  }).join('');
  out.push(card('Path from above', svg(putts.length * 34 + 16, rows) + '<p>Sideways movement enlarged 4×.</p>'));

  const speedChart = (key, unit) => {
    const t0 = Math.min(...putts.map(p => p.trace[0].t)), t1 = Math.max(...putts.map(p => p.trace.at(-1).t));
    const vals = putts.flatMap(p => p.trace.map(r => r[key])), lo = Math.min(0, ...vals), hi = Math.max(...vals, 0.1);
    const x = t => 30 + 280 * (t - t0) / (t1 - t0), y = v => 130 - 115 * (v - lo) / (hi - lo);
    return svg(150, ln(30, y(0), 310, y(0), '#8886') + ln(x(0), 10, x(0), 130, '#8888', 1, 'stroke-dasharray="3 3"') + txt(x(0), 9, 'impact') +
      putts.map((p, i) => poly(p.trace.map(r => [x(r.t), y(r[key])]), colour(ids[i]), 1.5, 0.8)).join('') +
      txt(26, y(hi) + 8, hi.toFixed(1), 'end') + txt(26, y(0), '0', 'end') + txt(310, 145, unit, 'end'));
  };
  out.push(card('Putter speed', speedChart('v', 'm/s') + `<p class="big">${fmtV(avg('putterSpeed'))}</p>`));
  out.push(card('Acceleration', speedChart('a', 'm/s²')));
  out.push(card('Face rotation through the stroke', speedChart('f', 'degrees')));

  out.push(card('Tempo', `<p class="big">${avg('tempo').toFixed(1)} : 1</p><p>Back ${avg('back').toFixed(2)} s, down ${avg('down').toFixed(2)} s.</p>` +
    strip(col('tempo'), ids, 1.4, 2.6, '1.4 faster', '2.6 slower')));

  out.push(card('Ball exit', `<p class="big">${deg(avg('ballDir'))} ${leftRight(avg('ballDir'))}</p>` +
    strip(col('ballDir'), ids, -4, 4, 'left −4°', '+4° right') + scored('ballDir') +
    `<p>Ball speed ${fmtV(avg('ballSpeed'))}. Smash ${avg('smash').toFixed(2)}.</p>`));

  const dots = putts.map((p, i) => `<circle cx="${160 - Math.max(-30, Math.min(30, p.impactMM)) * 3.5}" cy="${30 + (i % 3) * 7}" r="4.5" fill="${colour(ids[i])}"/>`).join('');
  out.push(card('Impact point', `<p class="big">${fmtL(Math.abs(avg('impactMM')), 1)} ${avg('impactMM') >= 0 ? 'toe' : 'heel'}</p>` +
    svg(75, '<rect x="20" y="15" width="280" height="42" rx="18" fill="#8884"/>' + ln(160, 10, 160, 62, 'currentColor', 1, 'stroke-dasharray="3 3"') + dots + txt(30, 72, 'toe') + txt(160, 72, 'centre') + txt(290, 72, 'heel'))));

  out.push(card('Would they drop?', '<table><tr><th>From</th><th>Putts</th><th></th></tr>' + [3, 6, 10, 15].map(ft => {
    const hit = col('ballDir').map(d => wouldDrop(d, ft));
    return `<tr><td>${ft} ft</td><td>${hit.map(h => h ? '●' : '○').join(' ')}</td><td>${hit.filter(Boolean).length} of ${hit.length}</td></tr>`;
  }).join('') + '</table><p>Flat green, right pace, start direction only.</p>'));
  return out.join('');
}
