// Folhas que sobem de baixo (briefing, seção 4.6).
import * as R from './regras.js';
import * as I from './icones.js';
import { S, sb, $, esc, hoje, ok, salvar, avisar, guardar, falhaDeRede, semRede } from './base.js';
import { carregarPessoas } from './dados.js';

let aoMudar = () => {};
let sair = () => {};
export function ligarFolhas(funcoes) { ({ aoMudar, sair } = funcoes); }

export function fecharFolha() { $('#folha').innerHTML = ''; }

/** Monta a folha e devolve o <form>. enviar() devolve true para fechar. */
function abrir(titulo, miolo, enviar) {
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
    if (!chip) return;
    chip.parentElement.querySelectorAll('.chip').forEach((c) => c.setAttribute('aria-pressed', c === chip));
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!enviar) return;
    const botao = form.querySelector('.principal');
    if (botao.disabled) return;
    botao.disabled = true;
    erro(form, '');
    const pronto = await enviar(form);
    botao.disabled = false;
    if (pronto && form.isConnected) fecharFolha();
    if (pronto) aoMudar();
  });
  return form;
}

const erro = (form, t) => { form.querySelector('.erro-folha').textContent = t; };

const campo = (rotulo, nome, valor = '', extra = 'type="text"') =>
  `<label class="campo"><span>${rotulo}</span><input name="${nome}" value="${esc(valor ?? '')}" ${extra}></label>`;
const numero = (rotulo, nome, valor, decimal = false) =>
  campo(rotulo, nome, valor == null ? '' : String(valor).replace('.', ','), `type="text" inputmode="${decimal ? 'decimal' : 'numeric'}"`);
const chips = (nome, opcoes, atual) =>
  `<div class="campo"><span>${nome.rotulo}</span><div class="chips" data-grupo="${nome.id}">${opcoes
    .map(([v, t]) => `<button type="button" class="chip" data-v="${v}" aria-pressed="${v === atual}">${t}</button>`).join('')}</div></div>`;
const escolha = (form, grupo) => form.querySelector(`[data-grupo="${grupo}"] .chip[aria-pressed="true"]`)?.dataset.v;
const texto = (form, nome) => form.elements[nome].value.trim();
/** '' -> null; "1.850" -> 1850; "79,4" -> 79.4; inválido -> NaN */
export function lerNumero(t) {
  let s = String(t).trim().replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
}
const botaoSalvar = (t = 'Salvar') => `<button type="submit" class="principal">${t}</button>`;
const botaoSair = () => '<button type="button" class="discreto" data-sair>Sair da conta</button>';
function ligarSair(form) {
  form.querySelector('[data-sair]')?.addEventListener('click', () => { fecharFolha(); sair(); });
}
const AREAS_CHIPS = Object.entries(R.AREAS).map(([v, a]) => [v, a.nome]);

/* ---------- Editar demanda ---------- */
export async function editarDemanda(id) {
  const d = (S.dados.demandas || []).find((x) => x.id === id);
  if (!d) return;
  let metas = [];
  try {
    metas = await sb.from('metas').select('id,titulo,casal_id').eq('ativa', true).order('criado_em').then(ok);
  } catch (e) {
    if (falhaDeRede(e)) semRede(true);
    avisar('Não deu para abrir. Tente de novo.');
    return;
  }
  const opcoes = ['<option value="">Nenhuma</option>']
    .concat(metas.map((m) => `<option value="${m.id}"${m.id === d.meta_id ? ' selected' : ''}>${esc(m.titulo)}</option>`));
  // meta do outro que não aparece para mim: mantém o vínculo como está
  if (d.meta_id && !metas.some((m) => m.id === d.meta_id)) opcoes.push(`<option value="${d.meta_id}" selected>Meta atual</option>`);
  const podeCompartilhar = !!S.casalId;
  const meu = d.dono_id === S.eu;

  const form = abrir('Editar demanda', `
    <div class="cartao">
      ${campo('Título', 'titulo', d.titulo, 'type="text" maxlength="300"')}
      ${chips({ id: 'area', rotulo: 'Área' }, AREAS_CHIPS, d.area)}
      ${chips({ id: 'quando', rotulo: 'Quando' }, [['hoje', 'Hoje'], ['semana', 'Semana'], ['depois', 'Depois']], d.quando)}
      ${chips({ id: 'prioridade', rotulo: 'Prioridade' }, [['nao', 'Normal'], ['sim', 'Prioridade']], d.prioridade ? 'sim' : 'nao')}
      <label class="campo"><span>Meta ligada</span><select name="meta">${opcoes.join('')}</select></label>
      ${podeCompartilhar ? `<div class="chave"><span>Compartilhar com o casal</span><button type="button" class="interruptor" role="switch" aria-label="Compartilhar com o casal" aria-checked="${!!d.casal_id}"${meu ? '' : ' disabled'}></button></div>` : ''}
    </div>
    ${botaoSalvar()}
    <button type="button" class="discreto perigo" data-apagar>Apagar</button>
  `, async (f) => {
    const titulo = texto(f, 'titulo');
    if (!titulo) { erro(f, 'Escreva o título.'); return false; }
    const area = escolha(f, 'area');
    const juntos = f.querySelector('.interruptor')?.getAttribute('aria-checked') === 'true';
    const feito = await salvar(() => sb.from('demandas').update({
      titulo,
      area,
      quando: escolha(f, 'quando'),
      prioridade: escolha(f, 'prioridade') === 'sim',
      meta_id: f.elements.meta.value || null,
      casal_id: podeCompartilhar ? (juntos ? S.casalId : null) : d.casal_id,
    }).eq('id', id));
    if (feito) guardar('area', area);
    return feito;
  });

  form.querySelector('.interruptor')?.addEventListener('click', (e) => {
    const b = e.currentTarget;
    b.setAttribute('aria-checked', b.getAttribute('aria-checked') !== 'true');
  });
  const apagar = form.querySelector('[data-apagar]');
  apagar.addEventListener('click', async () => {
    if (!apagar.dataset.certeza) {
      apagar.dataset.certeza = '1';
      apagar.textContent = 'Toque de novo para apagar';
      return;
    }
    if (await salvar(() => sb.from('demandas').delete().eq('id', id))) {
      fecharFolha();
      aoMudar();
    }
  });
}

/* ---------- Nova meta / Editar meta ---------- */
export function formMeta(id) {
  const m = id ? S.dados.metas?.metas.find((x) => x.id === id) : null;
  const AREA_DA_CATEGORIA = { trabalho: 'sistema', saude: 'saude', pessoal: 'relacionamento' };
  abrir(m ? 'Editar meta' : 'Nova meta', `
    <div class="cartao">
      ${campo('Título', 'titulo', m?.titulo, 'type="text" maxlength="200"')}
      ${chips({ id: 'categoria', rotulo: 'Categoria' }, [['trabalho', 'Trabalho'], ['saude', 'Saúde'], ['pessoal', 'Pessoal']],
        m?.categoria || (S.filtro !== 'todas' ? S.filtro : 'trabalho'))}
      ${campo('Prazo', 'prazo', m?.prazo, 'type="date"')}
      <div class="dupla">${numero('Alvo', 'alvo', m?.alvo, true)}${campo('Unidade', 'unidade', m?.unidade, 'type="text" maxlength="20"')}</div>
      ${m?.fonte_auto ? '' : numero('Atual', 'atual', m ? m.atual : 0, true)}
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const titulo = texto(f, 'titulo');
    const alvo = lerNumero(texto(f, 'alvo'));
    const atual = m?.fonte_auto ? Number(m.atual || 0) : lerNumero(texto(f, 'atual')) ?? 0;
    if (!titulo) { erro(f, 'Escreva o título.'); return false; }
    if (Number.isNaN(alvo) || Number.isNaN(atual)) { erro(f, 'Confira os números.'); return false; }
    const categoria = escolha(f, 'categoria');
    const dados = { titulo, categoria, prazo: f.elements.prazo.value || null, alvo, atual, unidade: texto(f, 'unidade') || null };
    if (!m || m.categoria !== categoria) dados.area = AREA_DA_CATEGORIA[categoria];
    return salvar(() => (m
      ? sb.from('metas').update(dados).eq('id', m.id)
      : sb.from('metas').insert({ ...dados, dono_id: S.eu })));
  });
}

/* ---------- Metas de saúde ---------- */
export function formMetasSaude() {
  const m = S.dados.saude?.meta || {};
  const form = abrir('Metas de saúde', `
    <div class="cartao">
      ${chips({ id: 'objetivo', rotulo: 'Objetivo' }, [['perda', 'Perda'], ['manutencao', 'Manutenção'], ['ganho', 'Ganho']], m.objetivo || 'perda')}
      <div class="dupla">${numero('Calorias (kcal)', 'kcal', m.kcal)}${numero('Proteína (g)', 'proteina_g', m.proteina_g)}</div>
      <div class="dupla">${numero('Carbo (g)', 'carbo_g', m.carbo_g)}${numero('Gordura (g)', 'gordura_g', m.gordura_g)}</div>
      <div class="dupla">${numero('Água (ml)', 'agua_ml', m.agua_ml)}${numero('Treinos por semana', 'treinos_semana', m.treinos_semana)}</div>
      ${numero('Passos', 'passos', m.passos)}
    </div>
    ${botaoSalvar()}
    ${botaoSair()}
  `, async (f) => {
    const campos = ['kcal', 'proteina_g', 'carbo_g', 'gordura_g', 'agua_ml', 'treinos_semana', 'passos'];
    const v = Object.fromEntries(campos.map((c) => [c, lerNumero(texto(f, c))]));
    if (campos.some((c) => Number.isNaN(v[c]))) { erro(f, 'Confira os números.'); return false; }
    if (['kcal', 'proteina_g', 'carbo_g', 'gordura_g', 'agua_ml'].some((c) => !v[c])) {
      erro(f, 'Preencha calorias, proteína, carbo, gordura e água.');
      return false;
    }
    for (const c of campos) if (v[c] != null) v[c] = Math.round(v[c]);
    // Uma linha por dia: dias anteriores nunca mudam; salvar de novo hoje atualiza a de hoje.
    return salvar(() => sb.from('saude_metas').upsert({
      ...v,
      objetivo: escolha(f, 'objetivo'),
      peso_alvo_kg: m.peso_alvo_kg ?? null,
      user_id: S.eu,
      vigente_desde: hoje(),
    }, { onConflict: 'user_id,vigente_desde' }));
  });
  ligarSair(form);
}

/* ---------- Registrar ---------- */
export function registrar(tipo) {
  if (tipo === 'treino') {
    abrir('Registrar treino', `
      <div class="cartao">
        ${chips({ id: 'modalidade', rotulo: 'Modalidade' }, [['Musculação', 'Musculação'], ['Corrida', 'Corrida'], ['Caminhada', 'Caminhada'], ['Outro', 'Outro']], 'Musculação')}
        ${campo('Descrição', 'descricao', '', 'type="text" maxlength="120" placeholder="Peito e tríceps"')}
        <div class="dupla">${numero('Duração (min)', 'duracao', null)}${numero('Calorias ativas', 'kcal', null)}</div>
      </div>
      ${botaoSalvar()}
    `, async (f) => {
      const duracao = lerNumero(texto(f, 'duracao'));
      const kcal = lerNumero(texto(f, 'kcal'));
      if (!duracao || Number.isNaN(kcal)) { erro(f, 'Informe a duração em minutos.'); return false; }
      return salvar(() => sb.from('treinos').insert({
        user_id: S.eu,
        data: hoje(),
        modalidade: escolha(f, 'modalidade'),
        descricao: texto(f, 'descricao') || null,
        duracao_min: Math.round(duracao),
        kcal_ativas: kcal == null ? null : Math.round(kcal),
        origem: 'manual',
      }));
    });
  } else if (tipo === 'passos') {
    abrir('Registrar passos', `
      <div class="cartao">${numero('Passos de hoje', 'passos', S.dados.saude?.passos ?? null)}</div>
      ${botaoSalvar()}
    `, async (f) => {
      const passos = lerNumero(texto(f, 'passos'));
      if (passos == null || Number.isNaN(passos)) { erro(f, 'Informe os passos.'); return false; }
      return salvar(() => sb.from('atividade_dia')
        .upsert({ user_id: S.eu, data: hoje(), passos: Math.round(passos), origem: 'manual' }, { onConflict: 'user_id,data' }));
    });
  } else {
    abrir('Registrar peso', `
      <div class="cartao">${numero('Peso de hoje (kg)', 'kg', null, true)}</div>
      ${botaoSalvar()}
    `, async (f) => {
      const kg = lerNumero(texto(f, 'kg'));
      if (!(kg >= 30 && kg <= 300)) { erro(f, 'Informe o peso em kg.'); return false; }
      return salvar(() => sb.from('peso').insert({ user_id: S.eu, data: hoje(), kg: Math.round(kg * 100) / 100, origem: 'manual' }));
    });
  }
}

/* ---------- Fechar meu dia ---------- */
export function fecharDia() {
  const d = S.dados.saude;
  if (!d) return;
  if (!d.meta) { formMetasSaude(); return; }
  const base = { meta: d.meta, nutricao: d.nutricao, aguaMl: d.aguaMl, treino: d.treino, temRefeicao: d.temRefeicao };
  let descanso = d.descanso;

  const lista = () => {
    const r = R.fechamento({ ...base, descanso });
    const x = r.detalhe;
    const alvo = (v) => (v == null ? '—' : R.num(v));
    const linhas = [
      ['Calorias', x.calorias.ok, `${R.num(x.calorias.valor)} de ${alvo(x.calorias.alvo)} kcal`],
      ['Proteína', x.proteina.ok, `${R.num(x.proteina.valor)} de ${alvo(x.proteina.alvo)} g`],
      ['Macros', x.macros.ok, `carbo ${R.num(x.macros.carbo)} de ${alvo(d.meta.carbo_g)} g · gordura ${R.num(x.macros.gordura)} de ${alvo(d.meta.gordura_g)} g`],
      ['Água', x.agua.ok, `${R.litros(x.agua.valor)} de ${x.agua.alvo == null ? '—' : R.litros(x.agua.alvo)} L`],
      ['Treino', x.treino.ok, descanso ? 'descanso' : d.treino ? `${d.treino.duracao_min ? `${d.treino.duracao_min} min` : 'registrado'}` : 'nenhum treino hoje'],
    ];
    return `${linhas.map(([nome, certo, sub]) => `<div class="linha-meta">
        <span style="width: 24px; height: 24px; flex-shrink: 0; border-radius: 99px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; ${certo ? 'background: #E5F5EA; color: #15803D' : 'background: #F1F3F6; color: #8792A2'}">${certo ? '✔' : '–'}</span>
        <div style="display: flex; flex-direction: column; gap: 1px"><span style="font-size: 14px; font-weight: 500">${nome}</span><span style="font-size: 12px; color: #5B6577">${sub}</span></div>
      </div>`).join('')}
      <div style="font-size: 13px; font-weight: 600; text-align: center">${r.resumo}${r.completo ? '' : ' · sem refeição registrada'}</div>`;
  };

  const form = abrir('Fechar meu dia', `
    <div class="cartao" data-lista>${lista()}</div>
    <div class="cartao"><div class="chave"><span>Hoje é descanso</span><button type="button" class="interruptor" role="switch" aria-label="Hoje é descanso" aria-checked="${descanso}"></button></div></div>
    ${botaoSalvar(d.fechado ? 'Fechar de novo' : 'Fechar o dia')}
  `, async () => {
    const r = R.fechamento({ ...base, descanso });
    return salvar(() => sb.from('fechamentos')
      .upsert({ user_id: S.eu, data: d.dia, ...r, fechado_em: new Date().toISOString() }, { onConflict: 'user_id,data' }));
  });
  form.querySelector('.interruptor').addEventListener('click', (e) => {
    descanso = !descanso;
    e.currentTarget.setAttribute('aria-checked', descanso);
    form.querySelector('[data-lista]').innerHTML = lista();
  });
}

/* ---------- O que eu compartilho ---------- */
export async function compartilhamento() {
  let atual;
  try {
    atual = await sb.from('compartilhamento').select('placar,treinos,agua,peso,alimentacao').eq('user_id', S.eu).single().then(ok);
    if (!S.perfis[S.parceiroId]) await carregarPessoas();
  } catch (e) {
    if (falhaDeRede(e)) semRede(true);
    avisar('Não deu para abrir. Tente de novo.');
    return;
  }
  const outro = S.perfis[S.parceiroId] || {};
  const para = outro.cor === '#BE185D' ? `a ${outro.nome}` : `o ${outro.nome}`;
  const chaves = [['placar', 'Placar do dia'], ['treinos', 'Treinos e passos'], ['agua', 'Água'], ['peso', 'Peso'], ['alimentacao', 'Alimentação']];
  const form = abrir(`O que eu mostro para ${para}`, `
    <div class="cartao">${chaves.map(([c, nome]) =>
      `<div class="chave"><span>${nome}</span><button type="button" class="interruptor" role="switch" data-chave="${c}" aria-label="${nome}" aria-checked="${!!atual[c]}"></button></div>`).join('')}</div>
    ${botaoSair()}
  `);
  ligarSair(form);
  form.querySelectorAll('[data-chave]').forEach((b) => b.addEventListener('click', async () => {
    const novo = b.getAttribute('aria-checked') !== 'true';
    b.setAttribute('aria-checked', novo);
    b.disabled = true;
    const feito = await salvar(() => sb.from('compartilhamento')
      .update({ [b.dataset.chave]: novo, atualizado_em: new Date().toISOString() }).eq('user_id', S.eu));
    b.disabled = false;
    if (!feito) b.setAttribute('aria-checked', !novo);
    else aoMudar();
  }));
}
