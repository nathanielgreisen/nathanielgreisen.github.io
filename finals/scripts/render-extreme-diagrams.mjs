import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extremeDiagramSpecs } from '../src/banks/data-extreme.js';

const directory = new URL('../public/figures/extreme/', import.meta.url);
mkdirSync(directory, { recursive: true });
const stroke = '#cee5d6';
const macSerif = '/System/Library/Fonts/Supplemental/Times New Roman.ttf';
const font = process.argv[2] ?? (existsSync(macSerif) ? macSerif : 'DejaVu-Serif');

for (const [name, { nodes, edges, directed }] of extremeDiagramSpecs) {
  const depth = Math.max(...Object.values(nodes).map(([, y]) => y));
  const width = 490;
  const radius = depth <= 1 ? 34 : 28;
  const levelHeight = depth <= 1 ? 103 : 78;
  const margin = radius + 9;
  const height = Math.ceil(2 * margin + depth * levelHeight);
  const points = Object.fromEntries(Object.entries(nodes).map(([id, [x, y, label]]) =>
    [id, [margin + x * (width - 2 * margin), margin + y * levelHeight, label ?? id]]));
  const lines = [];
  const weights = [];
  for (const [start, end, weight] of edges) {
    const [x, y] = points[start];
    const [x2, y2] = points[end];
    const length = Math.hypot(x2 - x, y2 - y);
    const dx = (x2 - x) / length;
    const dy = (y2 - y) / length;
    const sx = x + radius * dx;
    const sy = y + radius * dy;
    const ex = x2 - radius * dx;
    const ey = y2 - radius * dy;
    lines.push(`line ${sx},${sy} ${ex},${ey}`);
    if (directed) {
      lines.push(`line ${ex},${ey} ${ex - 12 * dx + 6 * dy},${ey - 12 * dy - 6 * dx}`,
        `line ${ex},${ey} ${ex - 12 * dx - 6 * dy},${ey - 12 * dy + 6 * dx}`);
    }
    if (weight !== undefined) {
      weights.push(`text ${(x + x2) / 2 + 15 * dy},${(y + y2) / 2 - 15 * dx + 5} '${String(weight).replace('-', '−')}'`);
    }
  }
  const labels = [];
  for (const [x, y, label] of Object.values(points)) {
    lines.push(`circle ${x},${y} ${x + radius},${y}`);
    labels.push(`text ${x},${y + radius * 0.4} '${label}'`);
  }
  const instructions = [
    '-size', `${width}x${height}`, 'xc:none', '-stroke', stroke, '-strokewidth', '2.3', '-fill', 'none',
    '-draw', `stroke-linecap round ${lines.join(' ')}`, '-font', font, '-fill', stroke, '-stroke', 'none',
    '-pointsize', depth <= 1 ? '39' : '33', '-draw', `text-anchor middle ${labels.join(' ')}`,
  ];
  if (weights.length) instructions.push('-pointsize', '26', '-draw', `text-anchor middle ${weights.join(' ')}`);
  execFileSync('magick', [...instructions, '-strip', '-define', 'png:color-type=6',
    fileURLToPath(new URL(`${name}.png`, directory))]);
}
