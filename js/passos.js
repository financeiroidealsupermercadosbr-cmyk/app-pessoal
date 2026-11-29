// Passos de uma demanda (demandas com pai_id).
// O banco conclui e reabre a principal sozinho: o app só marca os passos.
import { S, sb, esc, salvar, avisar } from './base.js';
import { anelPassos, atualizarAnel } from './partes.js';
import { mudou } from './folha.js';

export const COLUNAS_DEMANDA = 'id,dono_id,casal_id,meta_id,pai_id,ordem,titulo,area,quando,prioridade,feita,feita_em,criado_em';
export const ordenar = (passos) =>
  [...passos].sort((a, b) => a.ordem - b.ordem || String(a.criado_em).localeCompare(String(b.criado_em)));

const semMovimento = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Uma gravação de cada vez: duas juntas poderiam deixar a principal sem concluir.
let fila = Promise.resolve();
const naFila = (fn) => { fila = fila.then(fn, fn); return fila; };

const itemHtml = (p) => `<div class="passo${p.feita ? ' feito' : ''}" data-id="${p.id}">
  <button type="button" class="passo-check" role="checkbox" aria-checked="${p.feita}" aria-label="Marcar ${esc(p.titulo)}">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="traco" d="M5 12.5l4.5 4.5L19 7.5"></path></svg>
  </button>
  <span class="passo-titulo">${esc(p.titulo)}</span>
  <span class="etiqueta">Próximo</span>
  <span class="alca" aria-label="Arrastar para reordenar">≡</span>
</div>`;

export const marcacao = (podeAdicionar) => `<div class="cartao passos" data-passos>
  <div class="passos-topo"><span data-anel>${anelPassos(0, 0)}</span><span>Passos</span><span class="suave" data-conta></span></div>
  <div data-abertos></div>
  <div class="feitos-titulo" data-titulo-feitos hidden>Feitos</div>
  <div data-feitos></div>
  ${podeAdicionar ? `<button type="button" class="ligacao" data-mais>+ Adicionar passo</button>
  <div class="novo-passo" data-novo-passo hidden>
    <input name="novo_passo" maxlength="300" enterkeyhint="done" aria-label="Novo passo" placeholder="O que fazer">
    <button type="button" class="secundario azul" data-adicionar>Adicionar</button>
  </div>` : ''}
</div>`;

/** Liga o bloco já desenhado. d é a principal; passos é a lista dela. */
export function ligarPassos(form, d, passos, { aoMudarQuantidade = () => {} } = {}) {
  const bloco = form.querySelector('[data-passos]');
  const abertos = bloco.querySelector('[data-abertos]');
  const feitos = bloco.querySelector('[data-feitos]');
  const mais = bloco.querySelector('[data-mais]');
  const caixaNovo = bloco.querySelector('[data-novo-passo]');
  const itens = new Map();

  const criar = (p) => {
    const t = document.createElement('template');
    t.innerHTML = itemHtml(p).trim();
    itens.set(p.id, t.content.firstChild);
  };

  /** Anel, contagem, etiqueta "Próximo" e o que aparece. */
  function resumo() {
    const n = passos.filter((p) => p.feita).length;
    atualizarAnel(bloco.querySelector('[data-anel] svg'), n, passos.length);
    bloco.querySelector('[data-conta]').textContent = passos.length ? `${n}/${passos.length}` : '';
    const proximo = ordenar(passos).find((p) => !p.feita);
    for (const [id, el] of itens) el.classList.toggle('proximo', id === proximo?.id);
    bloco.querySelector('[data-titulo-feitos]').hidden = n === 0;
    d.feita = passos.length > 0 && n === passos.length;
    // principal concluída não recebe passo novo (o banco não a reabriria)
    if (mais) {
      mais.hidden = d.feita || !caixaNovo.hidden;
      if (d.feita) caixaNovo.hidden = true;
    }
  }

  /** Cada passo no seu grupo, na ordem; quem muda de lugar desliza (~300 ms). */
  function arrumar(animar = true) {
    const antes = new Map([...itens.values()].map((el) => [el, el.isConnected ? el.getBoundingClientRect().top : null]));
    for (const p of ordenar(passos)) (p.feita ? feitos : abertos).append(itens.get(p.id));
    resumo();
    if (!animar || semMovimento()) return;
    for (const [el, topo] of antes) {
      const delta = topo == null ? 0 : topo - el.getBoundingClientRect().top;
      if (delta) el.animate([{ transform: `translateY(${delta}px)` }, { transform: 'none' }], { duration: 300, easing: 'ease' });
    }
  }

  function pintarItem(p) {
    const el = itens.get(p.id);
    el.classList.toggle('feito', p.feita);
    el.querySelector('.passo-check').setAttribute('aria-checked', p.feita);
  }

  function festejar() {
    if (!semMovimento()) {
      bloco.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.02)' }, { transform: 'scale(1)' }], { duration: 400, easing: 'ease' });
    }
    avisar('Demanda concluída ✔', 2000);
  }

  function alternar(p) {
    p.feita = !p.feita;
    const marcado = p.feita;
    pintarItem(p);
    resumo();
    const concluiu = marcado && d.feita;
    setTimeout(() => { if (bloco.isConnected) arrumar(); }, semMovimento() ? 0 : 250);
    naFila(async () => {
      const feito = await salvar(() => sb.from('demandas').update({ feita: marcado }).eq('id', p.id));
      if (!feito) {
        p.feita = !marcado;
        pintarItem(p);
        arrumar(false);
        return;
      }
      if (concluiu && bloco.isConnected) festejar();
      mudou();
    });
  }

  bloco.addEventListener('click', (e) => {
    const check = e.target.closest('.passo-check');
    if (!check) return;
    const p = passos.find((x) => x.id === check.closest('.passo').dataset.id);
    if (p) alternar(p);
  });

  /* Arrastar pela alça ≡. Quem se mexe no documento são os vizinhos, para não soltar o toque. */
  bloco.addEventListener('pointerdown', (e) => {
    const alca = e.target.closest('.alca');
    const el = alca?.closest('.passo');
    if (!el || el.parentElement !== abertos) return;
    e.preventDefault();
    alca.setPointerCapture(e.pointerId);
    let origem = e.clientY;
    el.classList.add('arrastando');
    const mover = (ev) => {
      const delta = ev.clientY - origem;
      const antes = el.previousElementSibling;
      const depois = el.nextElementSibling;
      if (antes && delta < -antes.offsetHeight / 2) {
        origem -= antes.offsetHeight;
        abertos.insertBefore(antes, depois);
      } else if (depois && delta > depois.offsetHeight / 2) {
        origem += depois.offsetHeight;
        abertos.insertBefore(depois, el);
      }
      el.style.transform = `translateY(${ev.clientY - origem}px)`;
    };
    const soltar = () => {
      alca.removeEventListener('pointermove', mover);
      alca.removeEventListener('pointerup', soltar);
      alca.removeEventListener('pointercancel', soltar);
      el.classList.remove('arrastando');
      el.style.transform = '';
      gravarOrdem();
    };
    alca.addEventListener('pointermove', mover);
    alca.addEventListener('pointerup', soltar);
    alca.addEventListener('pointercancel', soltar);
  });

  function gravarOrdem() {
    const novos = [...abertos.children].map((el) => passos.find((p) => p.id === el.dataset.id));
    // reaproveita os números que os pendentes já tinham; se houver repetidos, numera de novo
    let numeros = novos.map((p) => p.ordem).sort((a, b) => a - b);
    if (new Set(numeros).size !== numeros.length) numeros = novos.map((_, i) => (i + 1) * 10);
    const mudados = novos.map((p, i) => [p, numeros[i], p.ordem]).filter(([p, n]) => p.ordem !== n);
    if (!mudados.length) return;
    for (const [p, n] of mudados) p.ordem = n;
    resumo();
    naFila(async () => {
      for (const [p, n] of mudados) {
        if (!(await salvar(() => sb.from('demandas').update({ ordem: n }).eq('id', p.id)))) {
          for (const [q, , velho] of mudados) q.ordem = velho;
          arrumar(false);
          return;
        }
      }
      mudou();
    });
  }

  if (mais) {
    const entrada = caixaNovo.querySelector('input');
    const adicionar = caixaNovo.querySelector('[data-adicionar]');
    const incluir = async () => {
      const titulo = entrada.value.trim();
      if (!titulo || adicionar.disabled) { entrada.focus(); return; }
      adicionar.disabled = true;
      let novo = null;
      const feito = await salvar(async () => {
        const r = await sb.from('demandas').insert({
          titulo,
          pai_id: d.id,
          ordem: Math.max(0, ...passos.map((p) => p.ordem)) + 10,
          area: d.area,
          quando: d.quando,
          origem: 'app',
          dono_id: S.eu,
        }).select(COLUNAS_DEMANDA).single();
        novo = r.data;
        return r;
      });
      adicionar.disabled = false;
      if (!feito) return;
      passos.push(novo);
      criar(novo);
      entrada.value = '';
      arrumar(false);
      entrada.focus();
      aoMudarQuantidade(passos.length);
      mudou();
    };
    mais.addEventListener('click', () => { caixaNovo.hidden = false; mais.hidden = true; entrada.focus(); });
    adicionar.addEventListener('click', incluir);
    entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); incluir(); } });
  }

  passos.forEach(criar);
  arrumar(false);
  return { abrirNovo: () => mais?.click() };
}
