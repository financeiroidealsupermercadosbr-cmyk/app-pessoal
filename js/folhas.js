// Folhas de demandas e metas: ver antes de editar, anotar, editar.
import * as R from './regras.js';
import { S, sb, esc, hoje, ok, salvar, avisar, guardar, ler as lerLocal, falhaDeRede, semRede } from './base.js';
import { COLUNAS_DEMANDA, ordenar, marcacao, ligarPassos } from './passos.js';
import { bolinhas, selo, artigoOutro, DUAS_LINHAS } from './partes.js';
import {
  abrir, fecharFolha, mudou, erro, campo, numero, chips, escolha, texto, interruptor, ligado,
  botaoSalvar, lerNumero, confirmarApagar, escolhaComNovo, ligarNovo,
} from './folha.js';

const QUANDO = [['hoje', 'Hoje'], ['semana', 'Semana'], ['depois', 'Depois']];
const dado = (rotulo, valor) => `<div class="dado"><span>${rotulo}</span><div>${valor}</div></div>`;
const dataLonga = (d) => `${R.dataCurta(d)} ${d.slice(0, 4)}`;

function falhou(e, frase = 'Não deu para abrir. Tente de novo.') {
  if (falhaDeRede(e)) semRede(true);
  avisar(frase);
}

/* ---------- Ver demanda (só leitura) ---------- */
export async function verDemanda(d, { dividir = false } = {}) {
  let passos = d.passos;
  if (!passos) {
    try {
      passos = ordenar(await sb.from('demandas').select(COLUNAS_DEMANDA).eq('pai_id', d.id).then(ok));
    } catch (e) {
      falhou(e);
      return;
    }
  }
  passos = passos.map((p) => ({ ...p }));
  d = { ...d, passos };
  // o passo herda o dono: só quem é dono consegue incluir
  const podeAdicionar = d.dono_id === S.eu;
  const comPassos = passos.length > 0 || dividir;
  const a = R.visualArea(S.areas, d.area);
  const form = abrir('Demanda', `
    <div class="cartao">
      <span class="titulo-inteiro">${esc(d.titulo)}</span>
      ${dado('Área', `<span style="display: flex; align-items: center; gap: 8px">${selo(a, 26)}${esc(a.nome)}</span>`)}
      ${dado('Quando', QUANDO.find((q) => q[0] === d.quando)?.[1] || '')}
      ${dado('Prioridade', d.prioridade ? 'Prioridade' : 'Normal')}
      ${dado('Meta ligada', `<span data-meta>${d.meta_id ? '…' : 'Nenhuma'}</span>`)}
      ${S.casalId ? dado('Compartilhada', d.casal_id ? `<span style="display: flex; align-items: center; gap: 8px">${bolinhas()}Com ${esc(d.dono_id === S.eu ? artigoOutro() : 'você')}</span>` : 'Não') : ''}
      ${dado('Criada em', dataLonga(R.dataSP(d.criado_em)))}
    </div>
    ${comPassos ? marcacao(podeAdicionar) : ''}
    <div data-acoes style="display: flex; flex-direction: column; gap: 10px">
      ${passos.length ? '' : `<button type="button" class="principal" data-concluir>${d.feita ? 'Marcar como pendente' : 'Concluir'}</button>`}
      <div class="dupla"><button type="button" class="secundario azul" data-editar>Editar</button><button type="button" class="secundario perigo" data-apagar>Apagar</button></div>
    </div>`);

  if (d.meta_id) {
    sb.from('metas').select('titulo').eq('id', d.meta_id).then(({ data }) => {
      const alvo = form.querySelector('[data-meta]');
      if (alvo) alvo.textContent = data?.[0]?.titulo || 'Meta não disponível';
    });
  }
  form.querySelector('[data-concluir]')?.addEventListener('click', async (e) => {
    e.currentTarget.disabled = true;
    if (await salvar(() => sb.from('demandas').update({ feita: !d.feita }).eq('id', d.id))) { fecharFolha(); mudou(); }
    else e.target.disabled = false;
  });
  form.querySelector('[data-editar]').addEventListener('click', () => editarDemanda(d));
  if (comPassos) {
    // com passos, quem conclui a principal é o banco
    const bloco = ligarPassos(form, d, passos, { aoMudarQuantidade: () => form.querySelector('[data-concluir]')?.remove() });
    if (dividir && !passos.length) bloco.abrirNovo();
  }
  confirmarApagar(form, form.querySelector('[data-apagar]'), passos.length ? 'Apagar esta demanda e os passos?' : 'Apagar esta demanda?',
    () => salvar(() => sb.from('demandas').delete().eq('id', d.id)));
}

/* ---------- Anotar demanda ---------- */
export function novaDemanda(titulo, aba, aoGravar) {
  const minhas = S.areas.filter((a) => a.dono_id === S.eu && a.ativa);
  const guardada = lerLocal(`area:${S.eu}`);
  const area = minhas.some((a) => a.chave === guardada) ? guardada : minhas[0]?.chave || 'sistema';
  const form = abrir('Nova demanda', `
    <div class="cartao">
      <span class="titulo-inteiro">${esc(titulo)}</span>
      ${escolhaComNovo('area', area)}
      ${chips({ id: 'quando', rotulo: 'Quando' }, QUANDO, aba)}
      ${S.casalId ? interruptor(`Compartilhar com ${artigoOutro()}`, 'casal', false) : ''}
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const escolhida = escolha(f, 'area') || area;
    const feito = await salvar(() => sb.from('demandas').insert({
      titulo,
      area: escolhida,
      quando: escolha(f, 'quando'),
      casal_id: ligado(f, 'casal') ? S.casalId : null,
      origem: 'app',
      dono_id: S.eu,
    }));
    if (feito) {
      guardar(`area:${S.eu}`, escolhida);
      aoGravar();
    }
    return feito;
  });
  ligarNovo(form, 'area');
}

/* ---------- Editar demanda ---------- */
export async function editarDemanda(d) {
  let metas;
  try {
    metas = await sb.from('metas').select('id,titulo').eq('ativa', true).order('criado_em').then(ok);
  } catch (e) {
    falhou(e);
    return;
  }
  const opcoes = ['<option value="">Nenhuma</option>']
    .concat(metas.map((m) => `<option value="${m.id}"${m.id === d.meta_id ? ' selected' : ''}>${esc(m.titulo)}</option>`));
  // meta do outro que não aparece para mim: mantém o vínculo como está
  if (d.meta_id && !metas.some((m) => m.id === d.meta_id)) opcoes.push(`<option value="${d.meta_id}" selected>Meta atual</option>`);
  const meu = d.dono_id === S.eu;

  const form = abrir('Editar demanda', `
    <div class="cartao">
      ${campo('Título', 'titulo', d.titulo, 'type="text" maxlength="300"')}
      ${escolhaComNovo('area', d.area)}
      ${chips({ id: 'quando', rotulo: 'Quando' }, QUANDO, d.quando)}
      ${chips({ id: 'prioridade', rotulo: 'Prioridade' }, [['nao', 'Normal'], ['sim', 'Prioridade']], d.prioridade ? 'sim' : 'nao')}
      <label class="campo"><span>Meta ligada</span><select name="meta">${opcoes.join('')}</select></label>
      ${S.casalId ? interruptor('Compartilhar com o casal', 'casal', d.casal_id, meu ? '' : 'disabled') : ''}
    </div>
    ${botaoSalvar()}
    ${!d.passos?.length && !d.feita && meu ? '<button type="button" class="secundario azul" data-dividir>Dividir em passos</button>' : ''}
    <div data-acoes style="display: flex; flex-direction: column"><button type="button" class="discreto perigo" data-apagar>Apagar</button></div>
  `, async (f) => {
    const titulo = texto(f, 'titulo');
    if (!titulo) { erro(f, 'Escreva o título.'); return false; }
    const area = escolha(f, 'area') || d.area;
    const casal_id = S.casalId ? (ligado(f, 'casal') ? S.casalId : null) : d.casal_id;
    let feito = await salvar(() => sb.from('demandas').update({
      titulo,
      area,
      quando: escolha(f, 'quando'),
      prioridade: escolha(f, 'prioridade') === 'sim',
      meta_id: f.elements.meta.value || null,
      casal_id,
    }).eq('id', d.id));
    // os passos acompanham o compartilhamento da principal (o banco só copia na criação)
    if (feito && casal_id !== d.casal_id) feito = await salvar(() => sb.from('demandas').update({ casal_id }).eq('pai_id', d.id));
    if (feito) guardar(`area:${S.eu}`, area);
    return feito;
  });
  ligarNovo(form, 'area');
  form.querySelector('[data-dividir]')?.addEventListener('click', () => verDemanda(d, { dividir: true }));
  confirmarApagar(form, form.querySelector('[data-apagar]'), 'Apagar esta demanda?',
    () => salvar(() => sb.from('demandas').delete().eq('id', d.id)));
}

/* ---------- Ver meta (só leitura) ---------- */
export function verMeta(m, treinosSemana, ligadas) {
  const v = R.visualMeta(m, S.areas, S.categorias);
  const cat = R.visualCategoria(S.categorias, m.categoria);
  const pct = R.progressoMeta(m, ligadas, treinosSemana);
  const conta = m.fonte_auto === 'treinos_semana'
    ? `${treinosSemana} de ${R.num(m.alvo, 0, 2)} treinos nesta semana`
    : m.alvo != null && Number(m.alvo) !== 0
      ? `${R.num(m.atual, 0, 2)} de ${R.num(m.alvo, 0, 2)} ${m.unidade || ''}`.trim()
      : 'Pelas demandas ligadas';
  const form = abrir('Meta', `
    <div class="cartao">
      <span class="titulo-inteiro">${esc(m.titulo)}</span>
      ${dado('Categoria', `<span style="display: flex; align-items: center; gap: 8px">${selo(v, 26)}${esc(cat.nome)}</span>`)}
      ${dado('Prazo', m.prazo ? dataLonga(m.prazo) : 'Sem prazo')}
      <div style="display: flex; justify-content: space-between; align-items: baseline"><span style="font-size: 12px; color: #5B6577">${esc(conta)}</span><span style="font-size: 15px; font-weight: 700; color: ${esc(v.fg)}">${pct}%</span></div>
      <div style="height: 6px; border-radius: 99px; background: #E8ECF2; overflow: hidden"><div class="barra" style="height: 6px; border-radius: 99px; width: ${pct}%; background: ${esc(v.fg)}"></div></div>
    </div>
    <div class="cartao"><span style="font-size: 14px; font-weight: 600">Demandas ligadas</span><div data-ligadas style="display: flex; flex-direction: column"><span class="suave">Carregando…</span></div></div>
    <div data-acoes>
      <div class="${m.dono_id === S.eu ? 'dupla' : ''}"><button type="button" class="secundario azul" data-editar>Editar</button>${m.dono_id === S.eu ? '<button type="button" class="secundario perigo" data-apagar>Apagar</button>' : ''}</div>
    </div>`);

  form.querySelector('[data-editar]').addEventListener('click', () => formMeta(m));
  const apagar = form.querySelector('[data-apagar]');
  if (apagar) {
    confirmarApagar(form, apagar, 'Apagar esta meta? As demandas ligadas continuam.',
      () => salvar(() => sb.from('metas').delete().eq('id', m.id)));
  }

  sb.from('demandas').select(COLUNAS_DEMANDA).is('pai_id', null).eq('meta_id', m.id).order('criado_em').then(({ data, error }) => {
    const lista = form.querySelector('[data-ligadas]');
    if (!lista) return;
    if (error) { lista.innerHTML = '<span class="suave">Não deu para carregar. Tente de novo.</span>'; return; }
    const ordenadas = [...data].sort((a, b) => a.feita - b.feita);
    lista.innerHTML = ordenadas.map((d, i) => `<button type="button" class="linha-ligada" data-i="${i}">
      <span class="marca${d.feita ? ' feita' : ''}">${d.feita ? '✔' : ''}</span>
      <span style="${DUAS_LINHAS}; ${d.feita ? 'color: #8792A2; text-decoration: line-through' : ''}">${esc(d.titulo)}</span>
    </button>`).join('') || '<span class="suave">Nenhuma demanda ligada.</span>';
    lista.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => verDemanda(ordenadas[b.dataset.i])));
  });
}

/* ---------- Nova meta / Editar meta ---------- */
export function formMeta(m = null) {
  const AREA_DA_CATEGORIA = { trabalho: 'sistema', saude: 'saude', pessoal: 'relacionamento' };
  const minhas = S.categorias.filter((c) => c.dono_id === S.eu && c.ativa);
  const categoria = m?.categoria || (minhas.some((c) => c.chave === S.filtro) ? S.filtro : minhas[0]?.chave || 'trabalho');
  const automatica = !!m?.fonte_auto;
  const mede = automatica || m?.alvo != null;

  const form = abrir(m ? 'Editar meta' : 'Nova meta', `
    <div class="cartao">
      ${campo('Título', 'titulo', m?.titulo, 'type="text" maxlength="200"')}
      ${escolhaComNovo('categoria', categoria)}
      <div class="campo"><span>Prazo</span><div style="display: flex; gap: 8px">
        <input name="prazo" type="date" value="${esc(m?.prazo || '')}" aria-label="Prazo" style="flex-grow: 1; width: 0">
        <button type="button" class="chip" data-sem-prazo aria-pressed="${!m?.prazo}" style="height: 44px; border-radius: 12px">Sem prazo</button>
      </div></div>
      ${automatica ? '' : interruptor('Medir por número?', 'medir', mede)}
      <div data-numeros style="display: flex; flex-direction: column; gap: 10px"${mede ? '' : ' hidden'}>
        ${numero('Quero chegar a', 'alvo', m?.alvo != null ? Number(m.alvo) : null, true)}
        ${campo('Contando em (ex.: clientes, kg, meses)', 'unidade', m?.unidade, 'type="text" maxlength="20"')}
        ${automatica ? '' : numero('Hoje estou em', 'atual', m && m.alvo != null ? Number(m.atual) : null, true)}
      </div>
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const titulo = texto(f, 'titulo');
    if (!titulo) { erro(f, 'Escreva o título.'); return false; }
    const comNumero = automatica || ligado(f, 'medir');
    const alvo = comNumero ? lerNumero(texto(f, 'alvo')) : null;
    const atual = automatica ? Number(m.atual || 0) : comNumero ? lerNumero(texto(f, 'atual')) ?? 0 : 0;
    if (comNumero && (alvo == null || Number.isNaN(alvo) || Number.isNaN(atual))) { erro(f, 'Diga em "Quero chegar a" um número.'); return false; }
    const cat = escolha(f, 'categoria') || categoria;
    // "atual" não aceita vazio no banco: desligado grava 0, e o progresso vem das demandas.
    const dados = { titulo, categoria: cat, prazo: f.elements.prazo.value || null, alvo, atual, unidade: comNumero ? texto(f, 'unidade') || null : null };
    if (!m || m.categoria !== cat) dados.area = AREA_DA_CATEGORIA[cat] || 'metas';
    return salvar(() => (m
      ? sb.from('metas').update(dados).eq('id', m.id)
      : sb.from('metas').insert({ ...dados, dono_id: S.eu })));
  });
  ligarNovo(form, 'categoria');
  const semPrazo = form.querySelector('[data-sem-prazo]');
  semPrazo.addEventListener('click', () => { form.elements.prazo.value = ''; semPrazo.setAttribute('aria-pressed', 'true'); });
  form.elements.prazo.addEventListener('input', () => semPrazo.setAttribute('aria-pressed', !form.elements.prazo.value));
  form.addEventListener('mudou', () => {
    if (!automatica) form.querySelector('[data-numeros]').hidden = !ligado(form, 'medir');
  });
}
