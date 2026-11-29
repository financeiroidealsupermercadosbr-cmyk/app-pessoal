// A folha que sobe de baixo e os campos usados nelas.
import * as R from './regras.js';
import * as I from './icones.js';
import { S, sb, $, esc, salvar } from './base.js';

let avisarMudanca = () => {};
export function aoSalvar(fn) { avisarMudanca = fn; }
/** Pede para a tela de trás ler o banco de novo. */
export const mudou = () => avisarMudanca();

let limpeza = null;
export function fecharFolha() {
  limpeza?.();
  limpeza = null;
  $('#folha').innerHTML = '';
}

/**
 * Monta a folha e devolve o <form>. enviar() devolve true para fechar.
 * opcoes.aoFechar: chamado quando a folha sai da tela (ex.: desligar a câmera).
 */
export function abrir(titulo, miolo, enviar, opcoes = {}) {
  fecharFolha();
  limpeza = opcoes.aoFechar || null;
  const raiz = $('#folha');
  raiz.innerHTML = `<div class="folha-fundo">
    <form class="folha-caixa" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" autocomplete="off" novalidate>
      <div class="folha-titulo"><span>${esc(titulo)}</span><button type="button" class="fechar" aria-label="Fechar">${I.fechar}</button></div>
      ${miolo}
      <div class="erro-folha" role="alert"></div>
    </form>
  </div>`;
  const form = raiz.querySelector('form');
  raiz.firstElementChild.addEventListener('click', (e) => { if (e.target === e.currentTarget) fecharFolha(); });
  form.querySelector('.fechar').addEventListener('click', fecharFolha);
  form.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip || !chip.closest('[data-grupo]')) return;
    chip.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c === chip));
  });
  form.addEventListener('click', (e) => {
    const chave = e.target.closest('.interruptor');
    if (!chave || chave.disabled || chave.dataset.manual != null) return;
    chave.setAttribute('aria-checked', chave.getAttribute('aria-checked') !== 'true');
    chave.dispatchEvent(new Event('mudou', { bubbles: true }));
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!enviar) return;
    const botao = form.querySelector('.principal[type="submit"]');
    if (botao?.disabled) return;
    if (botao) botao.disabled = true;
    erro(form, '');
    const pronto = await enviar(form);
    if (botao) botao.disabled = false;
    if (pronto && form.isConnected) fecharFolha();
    if (pronto) mudou();
  });
  return form;
}

export const erro = (form, t) => { form.querySelector('.erro-folha').textContent = t; };

export const campo = (rotulo, nome, valor = '', extra = 'type="text"') =>
  `<label class="campo"><span>${rotulo}</span><input name="${nome}" value="${esc(valor ?? '')}" ${extra}></label>`;
export const numero = (rotulo, nome, valor, decimal = false) =>
  campo(rotulo, nome, valor == null ? '' : String(valor).replace('.', ','), `type="text" inputmode="${decimal ? 'decimal' : 'numeric'}"`);
const chip = (v, t, atual) => `<button type="button" class="chip" data-v="${esc(v)}" aria-pressed="${v === atual}">${esc(t)}</button>`;
export const chips = ({ id, rotulo }, opcoes, atual, extra = '') =>
  `<div class="campo"><span>${rotulo}</span><div class="chips" data-grupo="${id}">${opcoes.map(([v, t]) => chip(v, t, atual)).join('')}${extra}</div></div>`;
export const escolha = (form, grupo) => form.querySelector(`[data-grupo="${grupo}"] .chip[aria-pressed="true"]`)?.dataset.v;
export const texto = (form, nome) => form.elements[nome].value.trim();
export const interruptor = (rotulo, nome, ligado, extra = '') =>
  `<div class="chave"><span>${esc(rotulo)}</span><button type="button" class="interruptor" role="switch" data-nome="${nome}" aria-label="${esc(rotulo)}" aria-checked="${!!ligado}" ${extra}></button></div>`;
export const ligado = (form, nome) => form.querySelector(`.interruptor[data-nome="${nome}"]`)?.getAttribute('aria-checked') === 'true';
export const botaoSalvar = (t = 'Salvar') => `<button type="submit" class="principal">${t}</button>`;

/** '' -> null; "1.850" -> 1850; "79,4" -> 79.4; inválido -> NaN */
export function lerNumero(t) {
  let s = String(t).trim().replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}

/** Troca os botões por uma pergunta antes de apagar. */
export function confirmarApagar(form, botao, pergunta, apagar) {
  botao.addEventListener('click', () => {
    const area = form.querySelector('[data-acoes]');
    const antes = [...area.children];
    const caixa = document.createElement('div');
    caixa.className = 'cartao';
    caixa.innerHTML = `<span style="font-size: 14px; font-weight: 600; text-align: center">${esc(pergunta)}</span>
      <div class="dupla"><button type="button" class="secundario" data-nao>Cancelar</button><button type="button" class="secundario perigo" data-sim>Apagar</button></div>`;
    area.replaceChildren(caixa);
    caixa.querySelector('[data-nao]').addEventListener('click', () => area.replaceChildren(...antes));
    caixa.querySelector('[data-sim]').addEventListener('click', async (e) => {
      e.currentTarget.disabled = true;
      if (await apagar()) { fecharFolha(); mudou(); } else area.replaceChildren(...antes);
    });
  });
}

/* ---------- Chips de área / categoria, com "+ Nova" ---------- */
const TIPOS = {
  area: { tabela: 'areas', rotulo: 'Área', novo: '+ Nova área', lista: () => S.areas, max: 30, repetida: 'Já existe uma área com esse nome.' },
  categoria: { tabela: 'meta_categorias', rotulo: 'Categoria', novo: '+ Nova categoria', lista: () => S.categorias, max: 20, repetida: 'Já existe uma categoria com esse nome.' },
};

export function escolhaComNovo(tipo, atual) {
  const t = TIPOS[tipo];
  const opcoes = t.lista().filter((x) => (x.dono_id === S.eu && x.ativa) || x.chave === atual).map((x) => [x.chave, x.nome]);
  if (atual && !opcoes.some((o) => o[0] === atual)) opcoes.push([atual, R.visualArea([], atual).nome]);
  return `${chips({ id: tipo, rotulo: t.rotulo }, opcoes, atual, `<button type="button" class="chip-acao" data-novo="${tipo}">${t.novo}</button>`)}
    <div class="novo-item" data-form-novo="${tipo}" hidden>
      <div class="${tipo === 'area' ? 'dupla' : ''}">
        ${campo('Nome', 'novo_nome', '', `type="text" maxlength="${t.max}"`)}
        ${tipo === 'area' ? campo('Sigla (até 3 letras)', 'novo_sigla', '', 'type="text" maxlength="3" autocapitalize="characters"') : ''}
      </div>
      <div class="campo"><span>Cor</span><div class="chips" data-grupo="cor_nova">${R.CORES.map(([cor], i) =>
        `<button type="button" class="chip cor" data-v="${cor}" aria-label="Cor ${i + 1}" aria-pressed="${i === 0}" style="background: ${cor}"></button>`).join('')}</div></div>
      <div class="dupla"><button type="button" class="secundario" data-cancelar-novo>Cancelar</button><button type="button" class="secundario azul" data-criar>Criar</button></div>
    </div>`;
}

export function ligarNovo(form, tipo) {
  const t = TIPOS[tipo];
  const mais = form.querySelector(`[data-novo="${tipo}"]`);
  const caixa = form.querySelector(`[data-form-novo="${tipo}"]`);
  const grupo = form.querySelector(`[data-grupo="${tipo}"]`);
  const criar = caixa.querySelector('[data-criar]');
  mais.addEventListener('click', () => { caixa.hidden = false; form.elements.novo_nome.focus(); });
  caixa.querySelector('[data-cancelar-novo]').addEventListener('click', () => { caixa.hidden = true; erro(form, ''); });
  caixa.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); criar.click(); } });
  criar.addEventListener('click', async () => {
    const nome = texto(form, 'novo_nome');
    const chave = R.chaveDe(nome);
    const minhas = t.lista().filter((x) => x.dono_id === S.eu);
    if (chave.length < 2) { erro(form, 'Use um nome com pelo menos 2 letras.'); return; }
    if (minhas.some((x) => x.chave === chave)) { erro(form, t.repetida); return; }
    const cor = escolha(form, 'cor_nova');
    const linha = { dono_id: S.eu, chave, nome, cor, ordem: Math.max(0, ...minhas.map((x) => x.ordem)) + 10 };
    if (tipo === 'area') {
      linha.sigla = (texto(form, 'novo_sigla') || R.semAcento(nome).slice(0, 2)).toUpperCase().slice(0, 3);
      linha.fundo = R.fundoDa(cor);
    }
    erro(form, '');
    criar.disabled = true;
    const feito = await salvar(() => sb.from(t.tabela).insert(linha));
    criar.disabled = false;
    if (!feito) return;
    t.lista().push({ ...linha, ativa: true });
    grupo.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', 'false'));
    mais.insertAdjacentHTML('beforebegin', chip(chave, nome, chave));
    caixa.hidden = true;
    form.elements.novo_nome.value = '';
    if (form.elements.novo_sigla) form.elements.novo_sigla.value = '';
    mudou();
  });
}
