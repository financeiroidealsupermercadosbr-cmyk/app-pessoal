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

/* ---------- Anel dos passos (28 px, como o de calorias) ---------- */
const VOLTA = 69.12; // 2 x pi x 11
const medidas = (feitos, total) => {
  const p = total ? feitos / total : 0;
  return { falta: (VOLTA * (1 - p)).toFixed(2), cheio: p === 1, vazio: p === 0 };
};
export function anelPassos(feitos, total) {
  const m = medidas(feitos, total);
  return `<svg class="anel-passos${m.cheio ? ' cheio' : ''}${m.vazio ? ' vazio-anel' : ''}" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
    <circle cx="14" cy="14" r="11" fill="none" stroke="#E8ECF2" stroke-width="3.5"></circle>
    <circle class="progresso" cx="14" cy="14" r="11" fill="none" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${VOLTA}" stroke-dashoffset="${m.falta}" transform="rotate(-90 14 14)"></circle>
    <path class="certo" d="M9.5 14.2l3 3 6-6.2" fill="none" stroke="#15803D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></path>
  </svg>`;
}
export function atualizarAnel(svg, feitos, total) {
  const m = medidas(feitos, total);
  svg.classList.toggle('cheio', m.cheio);
  svg.classList.toggle('vazio-anel', m.vazio);
  svg.querySelector('.progresso').setAttribute('stroke-dashoffset', m.falta);
}

/** Quebra em até 2 linhas; só na 3ª aparece "…". */
export const DUAS_LINHAS = 'display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere';
