// Gera os ícones: quadrado azul com o check do protótipo em branco. Uso: node ferramentas/gerar-icones.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

const AZUL = [0x1f, 0x5f, 0xbf];
const PONTOS = [[5, 12.5], [9.5, 17], [19, 7.5]]; // viewBox 24
const TRACO = 3.2;

const distancia = (px, py, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
};

function bloco(tipo, dados) {
  const corpo = Buffer.concat([Buffer.from(tipo), dados]);
  const fim = Buffer.alloc(4), ini = Buffer.alloc(4);
  ini.writeUInt32BE(dados.length);
  fim.writeUInt32BE(crc32(corpo) >>> 0);
  return Buffer.concat([ini, corpo, fim]);
}

function png(tam) {
  const escala = (tam * 0.64) / 14; // o desenho (14 de 24) ocupa 64% e fica na área segura
  const linhas = Buffer.alloc(tam * (tam * 3 + 1));
  for (let y = 0; y < tam; y++) {
    for (let x = 0; x < tam; x++) {
      const u = (x + 0.5 - tam / 2) / escala + 12;
      const v = (y + 0.5 - tam / 2) / escala + 12.25;
      const d = Math.min(distancia(u, v, PONTOS[0], PONTOS[1]), distancia(u, v, PONTOS[1], PONTOS[2]));
      const branco = Math.max(0, Math.min(1, (TRACO / 2 - d) * escala + 0.5));
      AZUL.forEach((c, i) => { linhas[y * (tam * 3 + 1) + 1 + x * 3 + i] = Math.round(c + (255 - c) * branco); });
    }
  }
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(tam, 0);
  cab.writeUInt32BE(tam, 4);
  cab[8] = 8; cab[9] = 2;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), bloco('IHDR', cab), bloco('IDAT', deflateSync(linhas)), bloco('IEND', Buffer.alloc(0))]);
}

mkdirSync(new URL('../icones/', import.meta.url), { recursive: true });
for (const t of [192, 512]) writeFileSync(new URL(`../icones/icone-${t}.png`, import.meta.url), png(t));
