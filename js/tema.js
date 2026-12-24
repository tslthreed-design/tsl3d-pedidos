/* Tema espacial: desenhos e animações. Não mexe nos dados. */
{
const calmo = matchMedia('(prefers-reduced-motion: reduce)').matches;
const sorte = (a, b) => a + Math.random() * (b - a);
const ajustar = c => {
  const d = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); }
  const x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0);
  return [x, w, h];
};

/* estação em construção, impressa camada por camada */
function estacao() {
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const R = 200, cx = 260, cy = 330, topo = 268;
  let placas = '', luzes = '';
  // casco: faixas de alturas diferentes, chapas em tons próximos e detalhes miúdos
  for (let y = topo - 22; y < cy + R;) {
    const alto = [9, 16, 24, 32][r() * 4 | 0], meia = Math.sqrt(Math.max(0, R * R - (Math.min(cy + R, Math.max(y, cy)) - cy) ** 2)) + 4;
    for (let x = cx - meia; x < cx + meia;) {
      const w = 18 + r() * r() * 120;
      placas += `<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="${alto}" fill="${['#8A98BF', '#8391B8', '#929FC5', '#7C8AB1'][r() * 4 | 0]}" stroke="#66749D" stroke-width=".8"/>`;
      if (r() > .5) placas += `<path d="M${(x + 4).toFixed(1)} ${y + alto / 2}h${(w * .3).toFixed(1)}m3 0h3m3 0h3" stroke="#5A6890" stroke-width="2.5"/>`;
      if (r() > .55) luzes += `<path d="M${(x + w * .4).toFixed(1)} ${y + 4}h2m3 0h2m3 0h${4 * r() | 0}" stroke="${r() > .3 ? '#FFE9A0' : '#7FE9FF'}" stroke-width="1.8"/>`;
      x += w;
    }
    y += alto;
  }
  const bico = 345, arcos = [0, 1, 2, 3].map(i => { const y = topo - 26 - i * 28, m = Math.sqrt(Math.max(0, R * R - (y - cy) ** 2)); return `<ellipse cx="${cx}" cy="${y}" rx="${m}" ry="${m * .13}"/>`; }).join('');
  const m = Math.sqrt(R * R - (topo - cy) ** 2);
  return `<svg viewBox="0 0 520 560" aria-hidden="true"><defs>
    <clipPath id="e1"><path d="M${cx - m} ${topo}A${R} ${R} 0 1 0 ${cx + m} ${topo}A${m} ${m * .13} 0 0 1 ${cx - m} ${topo}Z"/></clipPath>
    <radialGradient id="e2" cx=".3" cy=".35" r=".85"><stop offset=".25" stop-color="#0A1030" stop-opacity="0"/><stop offset=".8" stop-color="#050820" stop-opacity=".88"/></radialGradient>
    <linearGradient id="e3"><stop stop-color="#2A1580"/><stop offset=".45" stop-color="#9C78FF"/><stop offset="1" stop-color="#2A1580"/></linearGradient></defs>
    <g fill="none" stroke="#5FB4FF" stroke-width="1.4" stroke-dasharray="5 7" opacity=".75">${arcos}<path d="M${cx - m} ${topo}A${R} ${R} 0 0 1 ${cx + m} ${topo}M${cx} ${cy - R}V${topo}M${cx} ${cy - R}Q${cx - 115} ${cy - R + 30} ${cx - 130} ${topo}M${cx} ${cy - R}Q${cx + 115} ${cy - R + 30} ${cx + 130} ${topo}"/></g>
    <g clip-path="url(#e1)"><rect x="${cx - R}" y="${topo - 30}" width="${2 * R}" height="${R * 2}" fill="#4A5B94"/>${placas}<rect x="${cx - R}" y="${cy - 1}" width="${2 * R}" height="15" fill="#1A2350"/><rect x="${cx - R}" y="${cy + 5}" width="${2 * R}" height="3" fill="#3A4C8E"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#e2)"/>${luzes}</g>
    <ellipse cx="${cx}" cy="${topo}" rx="${m}" ry="${m * .13}" fill="#1B2A6E" stroke="#9BF0FF" stroke-width="3"/>
    <g fill="none" stroke="#4F6FD0" stroke-width="2">${[.75, .5, .25].map(k => `<ellipse cx="${cx}" cy="${topo}" rx="${m * k}" ry="${m * .13 * k}"/>`).join('')}</g>
    <g class="bico"><path d="M${bico + 90} -900V-60C${bico + 90} 40 ${bico} 40 ${bico} 120" fill="none" stroke="#B486FF" stroke-width="8"/><path d="M${bico + 90} -900V-60C${bico + 90} 40 ${bico} 40 ${bico} 120" fill="none" stroke="#EADBFF" stroke-width="2.500"/>
    <rect x="${bico - 34}" y="118" width="68" height="62" rx="6" fill="url(#e3)" stroke="#D9C8FF" stroke-width="2"/><rect x="${bico - 42}" y="178" width="84" height="15" rx="4" fill="#24127A" stroke="#D9C8FF" stroke-width="2"/><path d="M${bico - 24} 194H${bico + 24}L${bico + 6} 260H${bico - 6}Z" fill="url(#e3)" stroke="#D9C8FF" stroke-width="2"/><circle cx="${bico}" cy="266" r="8" fill="#fff"/></g>
    ${calmo ? '' : '<style>.bico{animation:im 7s ease-in-out infinite alternate}@keyframes im{to{transform:translateX(-170px)}}</style>'}</svg>`;
}
document.querySelector('.arte').innerHTML = estacao();

/* céu da entrada e salto para o hiperespaço */
function viagem(c, veloc, enquanto) {
  let E = [], ultimo = 0;
  const nova = z => ({x: sorte(-1, 1), y: sorte(-1, 1), z: z ?? 1, c: Math.random() > .75 ? '#8FD4FF' : '#fff'});
  for (let i = 0; i < 320; i++) E.push(nova(sorte(.05, 1)));
  const quadro = t => {
    if (!enquanto()) return;
    requestAnimationFrame(quadro);
    if (t - ultimo < 15) return;
    const dt = Math.min(.05, (t - ultimo) / 1000 || .016); ultimo = t;
    const [x, w, h] = ajustar(c), v = veloc(t), k = Math.max(w, h) * .55;
    x.clearRect(0, 0, w, h); x.lineCap = 'round';
    for (const e of E) {
      const z0 = e.z; e.z -= v * dt;
      if (e.z < .03) { Object.assign(e, nova()); continue; }
      const rabo = Math.min(1, z0 + v * .06), f = z => [w / 2 + e.x / z * k, h / 2 + e.y / z * k];
      const [ax, ay] = f(e.z), [bx, by] = f(rabo);
      if (ax < -50 || ax > w + 50 || ay < -50 || ay > h + 50) { Object.assign(e, nova()); continue; }
      x.globalAlpha = Math.min(1, (1 - e.z) * 1.6 + .15); x.strokeStyle = e.c; x.lineWidth = Math.min(3, .9 / e.z * .7);
      x.beginPath(); x.moveTo(bx, by); x.lineTo(ax + .1, ay); x.stroke();
    }
    x.globalAlpha = 1;
    if (calmo) enquanto = () => false;
  };
  requestAnimationFrame(quadro);
}
const login = document.querySelector('#tela-login'), app = document.querySelector('#tela-app');
viagem(document.querySelector('#ceu'), () => .045, () => !login.hidden);
let digitou = false;
document.querySelector('#form-login').addEventListener('submit', () => digitou = true);
const entrou = new MutationObserver(() => {
  if (app.hidden) return;
  entrou.disconnect();
  if (digitou && !calmo) {
    const c = document.createElement('canvas'); c.id = 'salto'; c.style.background = '#03050F'; document.body.append(c);
    const t0 = performance.now(); let vivo = true;
    viagem(c, t => .3 + Math.max(0, t - t0) / 1000 * 3.2, () => vivo);
    setTimeout(() => c.style.opacity = 0, 1000);
    setTimeout(() => { vivo = false; c.remove(); }, 1500);
  }
  batalha();
});
entrou.observe(app, {attributes: true, attributeFilter: ['hidden']});

/* batalha atrás do título: naves próprias da TSL3D contra a frota rival */
function batalha() {
  const c = document.querySelector('#batalha'), estrelas = Array.from({length: 170}, () => [Math.random(), Math.random(), sorte(.4, 1.5), sorte(.25, .9)]);
  let naves = [], tiros = [], fogo = [], ultimo = 0, visivel = true;
  const vigia = new IntersectionObserver(l => visivel = l[0].isIntersecting); vigia.observe(c);
  const area = (w, h) => w < 700 ? [10, w - 10, 12, 88] : [w * .42, w - 30, 16, 118];
  const nascer = (lado, w, h) => { const [a, b, t, u] = area(w, h); return {lado, x: lado ? w + 40 : a - 60, y: sorte(t, u), ang: lado ? Math.PI : 0, v: sorte(75, 105), espera: sorte(.5, 2)}; };
  const nave = (x, n) => {
    x.save(); x.translate(n.x, n.y); x.rotate(n.ang);
    const cor = n.lado ? '#FF5A5A' : '#48DDFF';
    x.fillStyle = cor; x.globalAlpha = .45; x.beginPath(); x.moveTo(-11, -3); x.lineTo(-24 - Math.random() * 7, 0); x.lineTo(-11, 3); x.fill(); x.globalAlpha = 1;
    if (n.lado) { // rival: garra
      x.fillStyle = '#5B6076'; x.beginPath(); x.moveTo(13, -11); x.quadraticCurveTo(-14, -13, -12, 0); x.quadraticCurveTo(-14, 13, 13, 11); x.quadraticCurveTo(-1, 7, 0, 0); x.quadraticCurveTo(-1, -7, 13, -11); x.fill();
      x.fillStyle = '#A9AFC6'; x.beginPath(); x.moveTo(13, -11); x.quadraticCurveTo(-14, -13, -12, 0); x.lineTo(-7, 0); x.quadraticCurveTo(-7, -8, 13, -11); x.fill();
    } else { // TSL3D: bico de impressora com asas
      x.fillStyle = '#6A4BE0'; x.beginPath(); x.moveTo(1, -3); x.lineTo(-13, -14); x.lineTo(-9, 0); x.lineTo(-13, 14); x.lineTo(1, 3); x.fill();
      x.fillStyle = '#E6ECFF'; x.beginPath(); x.moveTo(17, 0); x.lineTo(4, -4.500); x.lineTo(-11, -4.500); x.lineTo(-11, 0); x.fill();
      x.fillStyle = '#9FB0E8'; x.beginPath(); x.moveTo(17, 0); x.lineTo(4, 4.500); x.lineTo(-11, 4.500); x.lineTo(-11, 0); x.fill();
    }
    x.fillStyle = cor; x.beginPath(); x.arc(n.lado ? -7 : 3, 0, 2, 0, 7); x.fill();
    x.restore();
  };
  const cenario = (x, w, h) => {
    x.clearRect(0, 0, w, h);
    for (const [a, b, r, o] of estrelas) { x.globalAlpha = o; x.fillStyle = '#fff'; x.fillRect(a * w, b * h, r, r); }
    x.globalAlpha = 1;
    const px = w < 700 ? w * .84 : w * .62, py = w < 700 ? 58 : 205, R = w < 700 ? 40 : 150;
    const g = x.createRadialGradient(px - R * .45, py - R * .5, R * .1, px, py, R); g.addColorStop(0, '#5B7BFF'); g.addColorStop(.5, '#3B2AA8'); g.addColorStop(1, '#0B0A30');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, R, 0, 7); x.fill();
    x.save(); x.clip(); x.strokeStyle = '#ffffff14'; x.lineWidth = 2; for (let y = py - R; y < py + R; y += 6) { x.beginPath(); x.moveTo(px - R, y); x.lineTo(px + R, y); x.stroke(); } x.restore();
  };
  const quadro = t => {
    requestAnimationFrame(quadro);
    if (t - ultimo < 30 || !visivel || document.hidden || app.hidden) return;
    const dt = Math.min(.06, (t - ultimo) / 1000); ultimo = t;
    const [x, w, h] = ajustar(c); if (!w) return;
    const [a, b, y0, y1] = area(w, h), porLado = w < 700 ? 2 : 4;
    for (const l of [0, 1]) while (naves.filter(n => n.lado === l).length < porLado) naves.push(nascer(l, w, h));
    cenario(x, w, h);
    for (const n of naves) {
      const alvo = naves.filter(o => o.lado !== n.lado).sort((p, q) => Math.hypot(p.x - n.x, p.y - n.y) - Math.hypot(q.x - n.x, q.y - n.y))[0];
      const fora = n.x < a || n.x > b || n.y < y0 || n.y > y1, perto = alvo && Math.hypot(alvo.x - n.x, alvo.y - n.y) < 55;
      const [mx, my] = fora ? [(a + b) / 2, (y0 + y1) / 2] : alvo ? [alvo.x, alvo.y] : [n.x, n.y];
      let d = Math.atan2(my - n.y, mx - n.x) - n.ang; d = Math.atan2(Math.sin(d), Math.cos(d));
      if (perto && !fora) d = -d || 1;
      n.ang += Math.max(-2.300 * dt, Math.min(2.300 * dt, d));
      n.x += Math.cos(n.ang) * n.v * dt; n.y += Math.sin(n.ang) * n.v * dt; n.espera -= dt;
      if (n.espera < 0 && Math.abs(d) < .25 && !fora) { n.espera = sorte(.7, 1.800); tiros.push({x: n.x, y: n.y, ang: n.ang, lado: n.lado, vida: .8}); }
      nave(x, n);
    }
    x.lineCap = 'round';
    for (const s of tiros) {
      s.x += Math.cos(s.ang) * 330 * dt; s.y += Math.sin(s.ang) * 330 * dt; s.vida -= dt;
      const rx = Math.cos(s.ang) * 13, ry = Math.sin(s.ang) * 13;
      x.strokeStyle = s.lado ? '#FF4545' : '#5CFF8A'; x.lineWidth = 3; x.beginPath(); x.moveTo(s.x - rx, s.y - ry); x.lineTo(s.x, s.y); x.stroke();
      const n = naves.find(n => n.lado !== s.lado && Math.hypot(n.x - s.x, n.y - s.y) < 12);
      if (n) { s.vida = 0; naves = naves.filter(o => o !== n); fogo.push({x: n.x, y: n.y, t: 0, p: Array.from({length: 12}, () => [sorte(0, 6.300), sorte(20, 75)])}); }
    }
    tiros = tiros.filter(s => s.vida > 0);
    for (const f of fogo) {
      f.t += dt; const k = f.t / .7; x.globalAlpha = Math.max(0, 1 - k);
      x.fillStyle = '#FFE9A0'; x.beginPath(); x.arc(f.x, f.y, 5 + 13 * k, 0, 7); x.fill();
      x.fillStyle = '#FF8A3D'; for (const [g, v] of f.p) x.fillRect(f.x + Math.cos(g) * v * f.t, f.y + Math.sin(g) * v * f.t, 3, 3);
      x.globalAlpha = 1;
    }
    fogo = fogo.filter(f => f.t < .7);
    if (calmo) vigia.disconnect(), visivel = false;
  };
  requestAnimationFrame(quadro);
}
}
