// Perseu: passo de build do site.  Uso:  node tools/build.mjs
//
// 1. Redesenha o globo estático (o que aparece antes de o script assumir, ou quando ele
//    não roda) a partir dos mesmos contornos e da mesma projeção de docs/app.js, e grava
//    o resultado na regra .globe.is-static de docs/styles.css.
// 2. Monta perseu-novo-site.html: a página inteira em um arquivo só, com CSS, JS e imagens embutidos.
// 3. Gera as páginas que redirecionam os endereços do site anterior e o marcador .nojekyll.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ORIGIN = 'https://perseucounterintelligence.com';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const site = join(root, 'docs');
const js = readFileSync(join(site, 'app.js'), 'utf8');

/* ───────── 1. Globo estático ───────── */
const from = js.indexOf('var D = Math.PI / 180');
const to = js.indexOf('/* Estado */');
if (from < 0 || to < from) throw new Error('Trecho de dados do globo não encontrado em app.js');
const g = new Function(js.slice(from, to) +
  '\nreturn { HOME: HOME, cT: cT, sT: sT, dots: dots, grat: grat, NODES: NODES, ARCS: ARCS, LABELS: LABELS, B_ALPHA: B_ALPHA, B_SIZE: B_SIZE };')();

const S = 1000, R = S * 0.385, C = S / 2;
const PX = S / 600;               // 1 px de tela quando o globo tem 600 px de lado
const U = PX * 1.07;              // mesma "unit" do canvas nesse tamanho
const cL = Math.cos(g.HOME), sL = Math.sin(g.HOME);
const n1 = (v) => String(Math.round(v * 10) / 10);

function proj(x, y, z) {
  const x1 = x * cL - z * sL, z1 = x * sL + z * cL;
  return [C + R * x1, C - R * (y * g.cT - z1 * g.sT), y * g.sT + z1 * g.cT];
}
// Caminho com coordenadas inteiras e relativas; runs = listas de pontos contínuos.
function rel(runs, dot) {
  let d = '', px = 0, py = 0, first = true;
  for (const run of runs) {
    run.forEach(([x, y], i) => {
      x = Math.round(x); y = Math.round(y);
      const dx = x - px, dy = y - py;
      if (first) d += 'M' + x + ' ' + y;
      else d += (i ? 'l' : 'm') + dx + (dy < 0 ? '' : ' ') + dy;
      if (dot) d += 'h0';
      px = x; py = y; first = false;
    });
  }
  return d;
}

// Terra em pontos, nas mesmas quatro faixas de profundidade
const bucket = [[], [], [], []];
for (let i = 0; i < g.dots.length; i += 3) {
  const [x, y, z] = proj(g.dots[i], g.dots[i + 1], g.dots[i + 2]);
  if (z <= 0.02) continue;
  bucket[z < 0.2 ? 0 : z < 0.44 ? 1 : z < 0.7 ? 2 : 3].push([[x, y]]);
}
const r0 = Math.max(0.8, R * 0.0056);
const land = bucket.map((runs, b) =>
  `<path d='${rel(runs, true)}' stroke-opacity='${g.B_ALPHA[b]}' stroke-width='${n1(2 * r0 * g.B_SIZE[b])}'/>`).join('');

// Meridianos e paralelos (um ponto a cada 8°, só a face visível)
const gratRuns = [];
for (const line of g.grat) {
  let run = null;
  for (let i = 0; i < line.length; i += 6) {
    const [x, y, z] = proj(line[i], line[i + 1], line[i + 2]);
    if (z > 0) { if (!run) { run = []; gratRuns.push(run); } run.push([x, y]); } else run = null;
  }
}

// Arcos da rede
const arcRuns = [];
for (const a of g.ARCS) {
  let run = null;
  for (let s = 0; s <= a.n; s += 2) {
    const [x, y, z] = proj(a.pts[s * 3], a.pts[s * 3 + 1], a.pts[s * 3 + 2]);
    const seen = z >= 0 || ((x - C) ** 2 + (y - C) ** 2) > R * R;
    if (seen) { if (!run) { run = []; arcRuns.push(run); } run.push([x, y]); } else run = null;
  }
}

// Pontos da rede e legendas
const FS = 11.1 * PX, ADV = 0.6 * FS + 1.3 * PX;
let nodes = '';
for (const n of g.NODES) {
  const [x, y, z] = proj(n.v[0], n.v[1], n.v[2]);
  if (z <= 0.03) continue;
  const at = `cx='${n1(x)}' cy='${n1(y)}'`;
  nodes += n.hub
    ? `<circle ${at} r='${n1(11 * U)}' fill='none' stroke='#C6A66F' stroke-opacity='.5' vector-effect='non-scaling-stroke'/>` +
      `<circle ${at} r='${n1(8 * U)}' fill='#C6A66F' fill-opacity='.24'/><circle ${at} r='${n1(3.7 * U)}' fill='#E8D2A2'/>`
    : `<circle ${at} r='${n1(6.5 * U)}' fill='none' stroke='#C6A66F' stroke-opacity='.85' vector-effect='non-scaling-stroke'/>` +
      `<circle ${at} r='${n1(2.5 * U)}' fill='#ECE7DC'/>`;
  const txt = g.LABELS.pt[n.k].toUpperCase();
  const tw = txt.length * ADV - 1.3 * PX, w = tw + 12 * PX, h = FS + 9 * PX;
  let bx = n.side > 0 ? x + n.dx * PX : x - n.dx * PX - w;
  if (bx + w > S - 2) bx = x - n.dx * PX - w;
  if (bx < 2) bx = x + n.dx * PX;
  const by = Math.max(2, Math.min(S - h - 2, y + n.dy * PX - h / 2));
  nodes += `<rect x='${n1(bx)}' y='${n1(by)}' width='${n1(w)}' height='${n1(h)}' fill='#06090B' fill-opacity='.74'/>` +
    `<text x='${n1(bx + 6 * PX)}' y='${n1(by + h / 2 + 1)}' textLength='${n1(tw)}' fill='${n.hub ? '#E8D2A2' : '#ECE7DC'}'>${txt}</text>`;
}

// Aro graduado: os traços saem do tracejado de dois círculos
const tick = (major) => {
  const len = R * (major ? 0.045 : 0.018), r = R * 1.125 + len / 2, gap = 2 * Math.PI * r / (major ? 12 : 72) - 1.6;
  return `<circle cx='${C}' cy='${C}' r='${n1(r)}' fill='none' stroke='${major ? '#C6A66F' : '#ECE7DC'}' stroke-opacity='${major ? '.6' : '.2'}' ` +
    `stroke-width='${n1(len)}' stroke-dasharray='1.6 ${gap.toFixed(3)}' stroke-dashoffset='.8'/>`;
};

const svg =
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${S} ${S}'><defs>` +
  `<radialGradient id='h' gradientUnits='userSpaceOnUse' cx='${C}' cy='${C}' r='${n1(R * 1.29)}'><stop offset='.736' stop-color='#C6A66F' stop-opacity='.17'/><stop offset='1' stop-color='#C6A66F' stop-opacity='0'/></radialGradient>` +
  `<radialGradient id='s' gradientUnits='userSpaceOnUse' cx='${C}' cy='${C}' r='${n1(R * 1.02)}' fx='${n1(C - R * 0.38)}' fy='${n1(C - R * 0.42)}'><stop offset='0' stop-color='#192A33'/><stop offset='.55' stop-color='#0C151A'/><stop offset='1' stop-color='#070B0E'/></radialGradient>` +
  `<radialGradient id='e' gradientUnits='userSpaceOnUse' cx='${C}' cy='${C}' r='${n1(R)}'><stop offset='.58' stop-color='#05080A' stop-opacity='0'/><stop offset='1' stop-color='#05080A' stop-opacity='.64'/></radialGradient>` +
  `<path id='a' d='${rel(arcRuns)}' fill='none' stroke-linecap='round' stroke-linejoin='round' vector-effect='non-scaling-stroke'/></defs>` +
  `<circle cx='${C}' cy='${C}' r='${n1(R * 1.29)}' fill='url(#h)'/><circle cx='${C}' cy='${C}' r='${n1(R)}' fill='url(#s)'/>` +
  `<path d='${rel(gratRuns)}' fill='none' stroke='#ECE7DC' stroke-opacity='.055' stroke-linejoin='round' vector-effect='non-scaling-stroke'/>` +
  `<g fill='none' stroke='#CED3CD' stroke-linecap='round'>${land}</g>` +
  `<circle cx='${C}' cy='${C}' r='${n1(R)}' fill='url(#e)' stroke='#C6A66F' stroke-opacity='.55' vector-effect='non-scaling-stroke'/>` +
  `<use href='#a' stroke='#C6A66F' stroke-opacity='.15' stroke-width='5.3'/><use href='#a' stroke='#D6B880' stroke-opacity='.92' stroke-width='1.15'/>` +
  `<g font-family='Consolas,Menlo,monospace' font-size='${n1(FS)}' font-weight='500' dominant-baseline='central'>${nodes}</g>` +
  `<circle cx='${C}' cy='${C}' r='${n1(R * 1.105)}' fill='none' stroke='#ECE7DC' stroke-opacity='.1' vector-effect='non-scaling-stroke'/>` +
  tick(false) + tick(true) + `</svg>`;

const uri = 'data:image/svg+xml;charset=utf-8,' + svg
  .replace(/%/g, '%25').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, '%22')
  .replace(/[^\x20-\x7E]/g, (c) => encodeURIComponent(c));

let css = readFileSync(join(site, 'styles.css'), 'utf8');
const slot = /^\.globe\.is-static\{.*$/m;
if (!slot.test(css)) throw new Error('Regra .globe.is-static não encontrada em styles.css');
css = css.replace(slot, () => `.globe.is-static{background:url("${uri}") center/100% 100% no-repeat}`);
writeFileSync(join(site, 'styles.css'), css);

/* ───────── 2. Arquivo único ───────── */
const linkCss = '<link rel="stylesheet" href="styles.css">';
const tagJs = '<script src="app.js"></script>';
let html = readFileSync(join(site, 'index.html'), 'utf8');
if (!html.includes(linkCss) || !html.includes(tagJs)) throw new Error('Referências a styles.css ou app.js não encontradas em index.html');
html = html
  .replace(linkCss, () => '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '</style>')
  .replace(tagJs, () => '<script>\n' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
// Sozinho, o arquivo não tem pasta ao lado: as imagens vão embutidas e a privacidade aponta para o site publicado.
const b64 = (file, mime) => `data:${mime};base64,` + readFileSync(join(site, file)).toString('base64');
const logo = b64('perseu-logo.png', 'image/png');
const portrait = b64('jl-soares-560.jpg', 'image/jpeg');
const swaps = [
  [/ src="perseu-logo\.png"/g, 2, () => ` src="${logo}"`],
  [/ src="jl-soares\.jpg" srcset="[^"]*" sizes="[^"]*"/g, 1, () => ` src="${portrait}"`],
  [/ href="privacidade\/"/g, 1, () => ` href="${ORIGIN}/privacidade/"`],
  [/<link rel="apple-touch-icon"[^>]*>\r?\n/g, 1, () => ''],
];
for (const [re, n, to] of swaps) {
  const found = (html.match(re) || []).length;
  if (found !== n) throw new Error(`Arquivo único: esperava ${n} ocorrência(s) de ${re}, encontrei ${found}`);
  html = html.replace(re, to);
}
writeFileSync(join(root, 'perseu-novo-site.html'), html);

/* ───────── 3. Endereços do site anterior ─────────
   O site antigo tinha uma página por assunto. Cada endereço vira uma página mínima que leva
   à seção correspondente (caminhos relativos: servem na raiz do domínio e em subpasta). */
const moved = {
  'a-perseu': { to: '#perseu', hashes: { '#rede': '#rede', '#lideranca': '#perseu' } },
  'metodo': { to: '#metodo' },
  'publicacoes': { to: '#imprensa' },
  'casos': { to: '#casos' },
  'casos/blaze': { to: '#caso-blaze' },
  'casos/apec-unoeste': { to: '#caso-apec' },
  'casos/assessoria-executiva': { to: '#caso-executivo' },
  'casos/dtm-garage': { to: '#caso-dtm' },
  'casos/origem-perseu': { to: '#caso-zero' },
};
for (const [path, { to, hashes }] of Object.entries(moved)) {
  const up = '../'.repeat(path.split('/').length);
  const go = hashes
    ? `var h=${JSON.stringify(hashes)}[location.hash];location.replace(${JSON.stringify(up)}+(h||${JSON.stringify(to)}));`
    : `location.replace(${JSON.stringify(up + to)});`;
  mkdirSync(join(site, path), { recursive: true });
  writeFileSync(join(site, path, 'index.html'), `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Perseu Counterintelligence</title>
<link rel="canonical" href="${ORIGIN}/">
<script>${go}</script>
<meta http-equiv="refresh" content="0; url=${up + to}">
<style>html{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#06090B;color:#B6B7AF;font:400 1rem/1.6 "Segoe UI","Helvetica Neue",Arial,sans-serif;text-align:center}a{color:#C6A66F}</style>
</head>
<body>
<p>Esta página mudou de endereço. <a href="${up + to}">Continuar no site da Perseu</a></p>
</body>
</html>
`);
}
// O GitHub Pages publica a pasta como está, sem passar pelo Jekyll.
writeFileSync(join(site, '.nojekyll'), '');

const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + ' KB';
console.log('globo estático:', bucket.map((b) => b.length).join(' + '), 'pontos,', kb(uri));
console.log('styles.css', kb(css), '| app.js', kb(js), '| perseu-novo-site.html', kb(html));
console.log('endereços antigos redirecionados:', Object.keys(moved).length);
