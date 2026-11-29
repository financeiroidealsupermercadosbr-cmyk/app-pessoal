// Pedaços de tela usados nas listas e nas folhas.
import { S, esc } from './base.js';

/** Os dois do casal, o azul primeiro. */
export const dupla = () =>
  [S.eu, S.parceiroId]
    .map((id) => ({ id, ...(S.perfis[id] || {}) }))
    .sort((a, b) => (a.cor === '#1F5FBF' ? -1 : b.cor === '#1F5FBF' ? 1 : 0));

export const outro = () => S.perfis[S.parceiroId] || {};
/** "a Mikaelly" ou "o André". */
export const artigoOutro = () => (outro().cor === '#BE185D' ? `a ${outro().nome}` : `o ${outro().nome}`);

export function bolinhas(tamanho = 22, letra = 10) {
  return `<span style="display: flex; flex-shrink: 0">${dupla().filter((p) => p.inicial).map((p, i) =>
    `<span style="width: ${tamanho}px; height: ${tamanho}px; border-radius: 99px; background: ${esc(p.cor)}; color: #FFFFFF; font-size: ${letra}px; font-weight: 700; display: flex; align-items: center; justify-content: center; border: 2px solid #FFFFFF${i ? '; margin-left: -7px' : ''}">${esc(p.inicial)}</span>`).join('')}</span>`;
}

export const selo = (v, tamanho = 30) =>
  `<span style="width: ${tamanho}px; height: ${tamanho}px; flex-shrink: 0; border-radius: ${tamanho > 30 ? 10 : 9}px; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 700; color: ${esc(v.fg)}; background: ${esc(v.bg)}">${esc(v.sigla)}</span>`;

/** Quebra em até 2 linhas; só na 3ª aparece "…". */
export const DUAS_LINHAS = 'display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere';
