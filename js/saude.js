// Folhas da Saúde: refeição, código de barras, treino, peso, passos, metas, fechar o dia, compartilhamento.
import * as R from './regras.js';
import * as I from './icones.js';
import { S, sb, $, esc, hoje, ok, salvar, avisar, falhaDeRede, semRede } from './base.js';
import { carregarPessoas } from './dados.js';
import { artigoOutro } from './partes.js';
import { lerCamera } from './leitor.js';
import {
  abrir, fecharFolha, mudou, erro, campo, numero, chips, escolha, texto, interruptor, ligado,
  botaoSalvar, lerNumero,
} from './folha.js';

let sair = () => {};
export function aoSair(fn) { sair = fn; }
const botaoSair = () => '<button type="button" class="discreto" data-sair>Sair da conta</button>';
function ligarSair(form) {
  form.querySelector('[data-sair]')?.addEventListener('click', () => { fecharFolha(); sair(); });
}
function falhou(e, frase = 'Não deu para abrir. Tente de novo.') {
  if (falhaDeRede(e)) semRede(true);
  avisar(frase);
}

/* ---------- Refeições ---------- */

/** Cria a refeição e os itens; se os itens falharem, desfaz a refeição. */
async function gravarRefeicao({ descricao, origem, itens }) {
  return salvar(async () => {
    const nova = await sb.from('refeicoes')
      .insert({ user_id: S.eu, data: hoje(), tipo: R.tipoRefeicao(R.horaSP()), descricao, origem })
      .select('id').single();
    if (nova.error) return nova;
    const gravados = await sb.from('refeicao_itens')
      .insert(itens.map((i) => ({ ...i, refeicao_id: nova.data.id, user_id: S.eu })));
    if (gravados.error) await sb.from('refeicoes').delete().eq('id', nova.data.id);
    return gravados;
  });
}

const itemDaSalva = (i) => ({
  alimento: String(i.alimento || 'Item'),
  quantidade: i.quantidade ?? null,
  unidade: i.unidade ?? 'g',
  kcal: Number(i.kcal || 0),
  proteina_g: Number(i.proteina_g || 0),
  carbo_g: Number(i.carbo_g || 0),
  gordura_g: Number(i.gordura_g || 0),
  fibra_g: i.fibra_g ?? null,
  estimado: i.estimado ?? true,
  fonte: 'salva',
});

export function refeicao() {
  const form = abrir('Registrar refeição', `
    <div class="cartao" data-salvas><span class="suave">Carregando…</span></div>
    <div class="dupla larga">
      <button type="button" class="secundario azul com-icone" data-codigo>${I.codigo}Ler código de barras</button>
      <button type="button" class="secundario azul" data-outra>Outra</button>
    </div>
    <div class="cartao"><span style="font-size: 14px; font-weight: 600">Hoje</span><div data-hoje style="display: flex; flex-direction: column"><span class="suave">Carregando…</span></div></div>
    <button type="button" class="discreto" data-metas>Metas de saúde</button>
  `);
  form.querySelector('[data-codigo]').addEventListener('click', codigoBarras);
  form.querySelector('[data-outra]').addEventListener('click', outraRefeicao);
  form.querySelector('[data-metas]').addEventListener('click', formMetasSaude);
  listarSalvas(form);
  listarHoje(form);
}

async function listarSalvas(form) {
  const caixa = form.querySelector('[data-salvas]');
  let salvas;
  try {
    salvas = await sb.from('refeicoes_salvas').select('id,nome,itens,ordem').eq('user_id', S.eu).eq('ativa', true).order('ordem').then(ok);
  } catch (e) {
    caixa.innerHTML = '<span class="suave">Não deu para carregar. Tente de novo.</span>';
    if (falhaDeRede(e)) semRede(true);
    return;
  }
  if (!salvas.length) { caixa.innerHTML = '<span class="suave">Nenhuma refeição salva ainda.</span>'; return; }
  caixa.innerHTML = salvas.map((s, i) => `<button type="button" class="linha-salva" data-i="${i}">
    <span>${esc(s.nome)}</span><span class="suave">${R.num(Math.round(R.somaItens(s.itens, 'kcal')))} kcal</span></button>`).join('');
  caixa.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', async () => {
    const s = salvas[b.dataset.i];
    caixa.querySelectorAll('button').forEach((x) => { x.disabled = true; });
    if (await gravarRefeicao({ descricao: s.nome, origem: 'manual', itens: s.itens.map(itemDaSalva) })) {
      fecharFolha();
      mudou();
    } else caixa.querySelectorAll('button').forEach((x) => { x.disabled = false; });
  }));
}

async function listarHoje(form) {
  const caixa = form.querySelector('[data-hoje]');
  let refeicoes;
  let itens = [];
  try {
    refeicoes = await sb.from('refeicoes').select('id,tipo,descricao,criado_em').eq('user_id', S.eu).eq('data', hoje()).order('criado_em').then(ok);
    if (refeicoes.length) {
      itens = await sb.from('refeicao_itens').select('refeicao_id,alimento,kcal,estimado').in('refeicao_id', refeicoes.map((r) => r.id)).then(ok);
    }
  } catch (e) {
    caixa.innerHTML = '<span class="suave">Não deu para carregar. Tente de novo.</span>';
    if (falhaDeRede(e)) semRede(true);
    return;
  }
  caixa.innerHTML = refeicoes.map((r) => {
    const meus = itens.filter((i) => i.refeicao_id === r.id);
    const nome = r.descricao || meus.map((i) => i.alimento).join(', ') || 'Refeição';
    const aprox = meus.some((i) => i.estimado) ? '≈' : '';
    return `<div class="linha-refeicao">
      <div style="min-width: 0; flex-grow: 1"><div class="nome">${esc(nome)}</div><div class="suave">${R.NOMES_REFEICAO[r.tipo] || ''} · ${aprox}${R.num(Math.round(R.somaItens(meus, 'kcal')))} kcal</div></div>
      <button type="button" class="apagar" data-id="${r.id}" aria-label="Apagar ${esc(nome)}">Apagar</button>
    </div>`;
  }).join('') || '<span class="suave">Nada registrado hoje.</span>';
  caixa.querySelectorAll('[data-id]').forEach((b) => b.addEventListener('click', async () => {
    if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Confirmar'; return; }
    b.disabled = true;
    if (await salvar(() => sb.from('refeicoes').delete().eq('id', b.dataset.id))) {
      listarHoje(form);
      mudou();
    } else b.disabled = false;
  }));
}

function outraRefeicao() {
  abrir('Outra refeição', `
    <div class="cartao">
      ${campo('O que você comeu', 'descricao', '', 'type="text" maxlength="160"')}
      <div class="dupla">${numero('Calorias (kcal)', 'kcal', null)}${numero('Proteína (g)', 'proteina_g', null, true)}</div>
      <div class="dupla">${numero('Carbo (g)', 'carbo_g', null, true)}${numero('Gordura (g)', 'gordura_g', null, true)}</div>
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const descricao = texto(f, 'descricao');
    if (!descricao) { erro(f, 'Escreva o que você comeu.'); return false; }
    const nomes = ['kcal', 'proteina_g', 'carbo_g', 'gordura_g'];
    const v = nomes.map((n) => lerNumero(texto(f, n)));
    if (v.some(Number.isNaN)) { erro(f, 'Confira os números.'); return false; }
    const item = { alimento: descricao, quantidade: null, unidade: null, estimado: v.some((x) => x == null), fonte: 'manual' };
    nomes.forEach((n, i) => { item[n] = v[i] ?? 0; });
    return gravarRefeicao({ descricao, origem: 'manual', itens: [item] });
  });
}

/* ---------- Código de barras ---------- */
export function codigoBarras() {
  let desligar = () => {};
  let buscando = false;
  const form = abrir('Ler código de barras', `
    <div class="camera"><video muted playsinline></video><span class="mira"></span></div>
    <span class="suave" data-estado style="text-align: center">Aponte a câmera para o código.</span>
    <div class="cartao">${campo('Ou digite o código', 'codigo', '', 'type="text" inputmode="numeric" maxlength="14"')}</div>
    ${botaoSalvar('Buscar')}
  `, async (f) => {
    const codigo = texto(f, 'codigo').replace(/\D/g, '');
    if (!/^\d{6,14}$/.test(codigo)) { erro(f, 'O código tem de 6 a 14 números.'); return false; }
    await buscar(codigo);
    return false;
  }, { aoFechar: () => desligar() });

  const estado = form.querySelector('[data-estado]');
  async function buscar(codigo) {
    if (buscando) return;
    buscando = true;
    estado.textContent = 'Buscando…';
    try {
      const achado = await sb.from('alimentos').select('*').eq('codigo_barras', codigo).then(ok);
      if (!form.isConnected) return;
      if (achado[0]) { telaProduto(achado[0]); return; }
      const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=product_name,product_name_pt,brands,serving_quantity,nutriments`,
        { signal: AbortSignal.timeout(12000) });
      if (!r.ok && r.status !== 404) throw new Error('fora do ar');
      const resposta = await r.json().catch(() => null);
      if (!form.isConnected) return;
      const linha = R.doOpenFoodFacts(codigo, resposta);
      if (!linha) { telaRotulo(codigo, { nome: resposta?.product?.product_name, marca: resposta?.product?.brands }); return; }
      const gravada = { ...linha, criado_por: S.eu };
      const { error } = await sb.from('alimentos').insert(gravada);
      if (error && error.code !== '23505') avisar('Produto encontrado, mas não ficou guardado.');
      if (form.isConnected) telaProduto(gravada);
    } catch (e) {
      if (falhaDeRede(e)) semRede(true);
      if (form.isConnected) {
        estado.textContent = '';
        erro(form, 'Não deu para consultar. Tente de novo.');
        if (!form.querySelector('[data-rotulo]')) {
          form.insertAdjacentHTML('beforeend', '<button type="button" class="discreto" data-rotulo>Preencher pelo rótulo</button>');
          form.querySelector('[data-rotulo]').addEventListener('click', () => telaRotulo(codigo));
        }
      }
    } finally {
      buscando = false;
    }
  }

  const video = form.querySelector('video');
  desligar = lerCamera(video, (codigo) => {
    form.elements.codigo.value = codigo;
    buscar(codigo);
  }, () => {
    if (!form.isConnected) return;
    form.querySelector('.camera').hidden = true;
    estado.textContent = 'Não deu para abrir a câmera. Digite o código.';
  });
}

const macrosDe = (n) => `P ${R.num(n.proteina_g, 0, 1)} g · C ${R.num(n.carbo_g, 0, 1)} g · G ${R.num(n.gordura_g, 0, 1)} g`;

function telaProduto(a) {
  const porcao = Number(a.porcao_g) > 0 ? Number(a.porcao_g) : null;
  const base = R.nutrientes(a, porcao || 100);
  const aprox = a.conferido ? '' : '≈ ';
  const lerGramas = (f) => {
    const q = lerNumero(texto(f, 'quantidade'));
    if (!q || Number.isNaN(q)) return null;
    return { quantidade: q, emPorcoes: escolha(f, 'medida') === 'porcao', gramas: escolha(f, 'medida') === 'porcao' ? q * porcao : q };
  };

  const form = abrir('Produto', `
    <div class="cartao">
      <span class="titulo-inteiro">${esc(a.nome)}</span>
      ${a.marca ? `<span class="suave">${esc(a.marca)}</span>` : ''}
      <span style="font-size: 14px; font-weight: 600">${aprox}${R.num(base.kcal)} kcal por ${porcao ? `porção de ${R.num(porcao, 0, 1)} g` : '100 g'}</span>
      <span class="suave">${aprox}${macrosDe(base)}</span>
      ${a.conferido ? '' : '<button type="button" class="ligacao" data-conferir>Conferir com o rótulo</button>'}
    </div>
    <div class="cartao">
      ${porcao ? chips({ id: 'medida', rotulo: 'Medida' }, [['porcao', 'Porções'], ['g', 'Gramas']], 'porcao') : ''}
      ${numero('Quantidade', 'quantidade', porcao ? 1 : 100, true)}
      <span data-total style="font-size: 14px; font-weight: 600"></span>
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const q = lerGramas(f);
    if (!q || q.gramas > 5000) { erro(f, 'Informe a quantidade.'); return false; }
    return gravarRefeicao({
      descricao: a.nome,
      origem: a.conferido ? 'rotulo' : 'manual',
      itens: [{
        alimento: a.marca ? `${a.nome} (${a.marca})` : a.nome,
        quantidade: q.quantidade,
        unidade: q.emPorcoes ? 'porção' : 'g',
        ...R.nutrientes(a, q.gramas),
        estimado: !a.conferido,
        fonte: a.fonte,
        codigo_barras: a.codigo_barras,
      }],
    });
  });

  const total = () => {
    const q = lerGramas(form);
    const n = q && R.nutrientes(a, q.gramas);
    form.querySelector('[data-total]').textContent = n ? `${aprox}${R.num(n.kcal)} kcal · ${R.num(q.gramas, 0, 1)} g` : '';
  };
  form.addEventListener('input', total);
  form.querySelector('[data-grupo="medida"]')?.addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    form.elements.quantidade.value = chip.dataset.v === 'porcao' ? '1' : String(porcao).replace('.', ',');
    setTimeout(total, 0);
  });
  form.querySelector('[data-conferir]')?.addEventListener('click', () => telaRotulo(a.codigo_barras, a));
  total();
}

/** Formulário "Do rótulo": valores por porção, gravados por 100 g. */
function telaRotulo(codigo, base = {}) {
  const porcao = Number(base.porcao_g) > 0 ? Number(base.porcao_g) : null;
  const daPorcao = (v) => (porcao && v != null ? Math.round(Number(v) * porcao) / 100 : null);
  abrir('Do rótulo', `
    <div class="cartao">
      ${campo('Nome do produto', 'nome', base.nome || '', 'type="text" maxlength="120"')}
      <div class="dupla">${numero('Porção (g)', 'porcao', porcao, true)}${numero('Calorias (kcal)', 'kcal', daPorcao(base.kcal_100g), true)}</div>
      <div class="dupla">${numero('Proteína (g)', 'proteina', daPorcao(base.proteina_100g), true)}${numero('Carbo (g)', 'carbo', daPorcao(base.carbo_100g), true)}</div>
      ${numero('Gordura (g)', 'gordura', daPorcao(base.gordura_100g), true)}
      <span class="suave">Valores por porção, como no rótulo. Código ${esc(codigo)}.</span>
    </div>
    ${botaoSalvar('Continuar')}
  `, async (f) => {
    const nome = texto(f, 'nome');
    const [g, kcal, p, c, gord] = ['porcao', 'kcal', 'proteina', 'carbo', 'gordura'].map((n) => lerNumero(texto(f, n)));
    if (!nome) { erro(f, 'Escreva o nome do produto.'); return false; }
    if (!(g > 0) || kcal == null || [g, kcal, p, c, gord].some(Number.isNaN)) { erro(f, 'Preencha a porção e as calorias.'); return false; }
    const linha = {
      codigo_barras: codigo,
      nome,
      marca: base.marca ? String(base.marca).split(',')[0].trim() : null,
      porcao_g: g,
      kcal_100g: R.por100(kcal, g),
      proteina_100g: R.por100(p, g),
      carbo_100g: R.por100(c, g),
      gordura_100g: R.por100(gord, g),
      fonte: 'rotulo',
      conferido: true,
      criado_por: S.eu,
    };
    if (await salvar(() => sb.from('alimentos').upsert(linha, { onConflict: 'codigo_barras' }))) telaProduto(linha);
    return false;
  });
}

/* ---------- Treino ---------- */
export function treino() {
  const d = S.dados.saude;
  if (!d) return;
  const dia = R.DIAS_PLANO[R.diaSemana(d.dia) - 1];
  const p = d.planoHoje;
  const exercicios = (Array.isArray(p?.exercicios) ? p.exercicios : [])
    .map((e) => (typeof e === 'string' ? e : e?.nome)).filter(Boolean);
  const podeFeito = p && !p.descanso;

  const form = abrir('Treino de hoje', `
    <div class="cartao">
      <span class="suave">${dia}</span>
      <span class="titulo-inteiro">${p ? esc(p.descanso ? 'Descanso' : p.titulo) : 'Sem plano para hoje'}</span>
      ${podeFeito && exercicios.length ? `<span class="suave">${exercicios.map(esc).join(' · ')}</span>` : ''}
      ${d.treino ? `<span style="font-size: 13px; color: #15803D">✔ Registrado: ${esc([d.treino.descricao || d.treino.modalidade, d.treino.duracao_min ? `${d.treino.duracao_min} min` : ''].filter(Boolean).join(' · '))}</span>` : ''}
      ${podeFeito ? numero('Duração (min)', 'duracao', 60) : ''}
    </div>
    ${podeFeito ? botaoSalvar('Feito') : ''}
    <button type="button" class="secundario azul" data-plano>Editar meu plano da semana</button>
    <button type="button" class="discreto" data-avulso>Registrar outro treino</button>
  `, podeFeito ? async (f) => {
    const duracao = lerNumero(texto(f, 'duracao'));
    if (!duracao) { erro(f, 'Informe a duração em minutos.'); return false; }
    return salvar(() => sb.from('treinos').insert({
      user_id: S.eu,
      data: hoje(),
      modalidade: p.titulo,
      duracao_min: Math.round(duracao),
      exercicios: p.exercicios ?? null,
      origem: 'manual',
    }));
  } : null);
  form.querySelector('[data-plano]').addEventListener('click', planoSemana);
  form.querySelector('[data-avulso]').addEventListener('click', treinoAvulso);
}

function planoSemana() {
  const atual = new Map((S.dados.saude?.plano || []).map((p) => [p.dia_semana, p]));
  abrir('Meu plano da semana', `
    ${R.DIAS_PLANO.map((nome, i) => {
      const p = atual.get(i + 1);
      return `<div class="cartao dia-plano">
        ${campo(nome, `titulo${i + 1}`, p && !(p.descanso && p.titulo === 'Descanso') ? p.titulo : '', 'type="text" maxlength="60" placeholder="Título do treino"')}
        ${interruptor('Descanso', `descanso${i + 1}`, p?.descanso)}
      </div>`;
    }).join('')}
    ${botaoSalvar()}
  `, async (f) => {
    const gravar = [];
    const apagar = [];
    for (let dia = 1; dia <= 7; dia++) {
      const titulo = texto(f, `titulo${dia}`);
      const descanso = ligado(f, `descanso${dia}`);
      const antes = atual.get(dia);
      if (!titulo && !descanso) {
        if (antes) apagar.push(dia);
        continue;
      }
      const novo = titulo || 'Descanso';
      if (antes && antes.titulo === novo && antes.descanso === descanso) continue;
      gravar.push({ user_id: S.eu, dia_semana: dia, titulo: novo, descanso });
    }
    if (gravar.length && !(await salvar(() => sb.from('plano_treino').upsert(gravar, { onConflict: 'user_id,dia_semana' })))) return false;
    if (apagar.length && !(await salvar(() => sb.from('plano_treino').delete().eq('user_id', S.eu).in('dia_semana', apagar)))) return false;
    return true;
  });
}

function treinoAvulso() {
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
}

/* ---------- Passos e peso ---------- */
export function registrar(tipo) {
  if (tipo === 'passos') {
    abrir('Registrar passos', `
      <div class="cartao">${numero('Passos de hoje', 'passos', S.dados.saude?.passos ?? null)}</div>
      ${botaoSalvar()}
    `, async (f) => {
      const passos = lerNumero(texto(f, 'passos'));
      if (passos == null || Number.isNaN(passos)) { erro(f, 'Informe os passos.'); return false; }
      return salvar(() => sb.from('atividade_dia')
        .upsert({ user_id: S.eu, data: hoje(), passos: Math.round(passos), origem: 'manual' }, { onConflict: 'user_id,data' }));
    });
    return;
  }
  abrir('Registrar peso', `
    <div class="cartao">
      ${numero('Peso de hoje (kg)', 'kg', null, true)}
      ${chips({ id: 'contexto', rotulo: 'Quando pesou' }, [['manha_jejum', 'Manhã em jejum'], ['outro', 'Outro horário']], 'manha_jejum')}
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const kg = lerNumero(texto(f, 'kg'));
    if (!(kg >= 30 && kg <= 300)) { erro(f, 'Informe o peso em kg.'); return false; }
    return salvar(() => sb.from('peso').insert({
      user_id: S.eu, data: hoje(), kg: Math.round(kg * 100) / 100, contexto: escolha(f, 'contexto'), origem: 'manual',
    }));
  });
}

/* ---------- Metas de saúde ---------- */
export function formMetasSaude() {
  const d = S.dados.saude;
  const m = d?.meta || {};
  const c = d?.corpo || {};
  const v = d?.vcorpo || {};
  const idade = v.idade ?? c.idade_informada ?? null;
  const pesoRegistrado = d?.pesos?.length ? Number(R.resumoPeso(d.pesos).kg) : null;

  /** Lê o bloco "Seu corpo" como está na tela. */
  const lerCorpo = (f) => ({
    sexo: escolha(f, 'sexo') || null,
    idade: c.nascimento ? idade : lerNumero(texto(f, 'idade')),
    altura: lerNumero(texto(f, 'altura')),
    atividade: escolha(f, 'atividade') || null,
    peso: pesoRegistrado ?? lerNumero(texto(f, 'peso_corpo')),
  });
  let calculo = null;
  let corpoInicial = '';

  const form = abrir('Metas de saúde', `
    <div class="cartao">
      <span style="font-size: 14px; font-weight: 600">Seu corpo</span>
      ${chips({ id: 'sexo', rotulo: 'Sexo' }, [['M', 'Masculino'], ['F', 'Feminino']], c.sexo)}
      <div class="dupla">
        ${c.nascimento
          ? `<div class="campo"><span>Idade</span><div style="height: 44px; display: flex; align-items: center; font-size: 16px">${idade} anos</div></div>`
          : numero('Idade', 'idade', idade)}
        ${numero('Altura (cm)', 'altura', c.altura_cm != null ? Number(c.altura_cm) : null, true)}
      </div>
      ${chips({ id: 'atividade', rotulo: 'Atividade' }, R.ATIVIDADES.map(([id, nome]) => [id, nome]), c.atividade || 'moderado')}
      ${pesoRegistrado == null ? numero('Peso (kg)', 'peso_corpo', c.peso_informado_kg != null ? Number(c.peso_informado_kg) : null, true) : ''}
      <div data-conta style="border-top: 1px solid #EDF0F4; padding-top: 10px; display: flex; flex-direction: column; gap: 6px"></div>
    </div>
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
    const valores = Object.fromEntries(campos.map((k) => [k, lerNumero(texto(f, k))]));
    if (campos.some((k) => Number.isNaN(valores[k]))) { erro(f, 'Confira os números.'); return false; }
    if (['kcal', 'proteina_g', 'carbo_g', 'gordura_g', 'agua_ml'].some((k) => !valores[k])) {
      erro(f, 'Preencha calorias, proteína, carbo, gordura e água.');
      return false;
    }
    for (const k of campos) if (valores[k] != null) valores[k] = Math.round(valores[k]);

    // Corpo: só grava se foi mexido.
    if (JSON.stringify(lerCorpo(f)) !== corpoInicial) {
      const x = lerCorpo(f);
      if (!R.sugestao(x)) { erro(f, 'Confira os dados do seu corpo.'); return false; }
      const linha = { user_id: S.eu, sexo: x.sexo, altura_cm: x.altura, atividade: x.atividade };
      if (!c.nascimento) linha.idade_informada = Math.round(x.idade);
      if (pesoRegistrado == null) linha.peso_informado_kg = x.peso;
      if (!(await salvar(() => sb.from('corpo').upsert(linha, { onConflict: 'user_id' })))) return false;
    }

    // Uma linha por dia: dias anteriores nunca mudam; salvar de novo hoje atualiza a de hoje.
    return salvar(() => sb.from('saude_metas').upsert({
      ...valores,
      objetivo: escolha(f, 'objetivo'),
      peso_alvo_kg: m.peso_alvo_kg ?? null,
      user_id: S.eu,
      vigente_desde: hoje(),
    }, { onConflict: 'user_id,vigente_desde' }));
  });
  ligarSair(form);

  corpoInicial = JSON.stringify(lerCorpo(form));
  const conta = form.querySelector('[data-conta]');
  const atualizar = () => {
    calculo = R.sugestao({ ...lerCorpo(form), objetivo: escolha(form, 'objetivo') });
    conta.innerHTML = calculo
      ? `<span style="font-size: 12px; color: #5B6577">TMB ${R.num(calculo.tmb)} kcal · gasto ${R.num(calculo.gasto)} kcal</span>
        <span style="font-size: 14px; font-weight: 600">Meta sugerida: ${R.num(calculo.kcal)} kcal</span>
        <span style="font-size: 12px; color: #5B6577">Proteína ${calculo.proteina} g · Gordura ${calculo.gordura} g · Carbo ${calculo.carbo} g</span>
        <button type="button" class="chip-acao" data-usar style="align-self: flex-start">Usar a sugestão</button>`
      : '<span style="font-size: 12px; color: #5B6577">Preencha os dados para ver a meta sugerida.</span>';
  };
  conta.addEventListener('click', (e) => {
    if (!e.target.closest('[data-usar]') || !calculo) return;
    form.elements.kcal.value = calculo.kcal;
    form.elements.proteina_g.value = calculo.proteina;
    form.elements.gordura_g.value = calculo.gordura;
    form.elements.carbo_g.value = calculo.carbo;
  });
  form.addEventListener('input', atualizar);
  form.addEventListener('click', (e) => { if (e.target.closest('[data-grupo]')) atualizar(); });
  atualizar();
}

/* ---------- Fechar meu dia ---------- */
export function fecharDia() {
  const d = S.dados.saude;
  if (!d) return;
  if (!d.meta) { formMetasSaude(); return; }
  const base = { meta: d.meta, nutricao: d.nutricao, aguaMl: d.aguaMl, treino: d.treino, temRefeicao: d.temRefeicao };
  // dia já fechado: vale o que foi salvo; senão, o descanso do plano da semana
  let descanso = d.fechado ? d.descanso : !!d.planoHoje?.descanso;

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
    <div class="cartao">${interruptor('Hoje é descanso', 'descanso', descanso)}</div>
    ${botaoSalvar(d.fechado ? 'Fechar de novo' : 'Fechar o dia')}
  `, async () => {
    const r = R.fechamento({ ...base, descanso });
    return salvar(() => sb.from('fechamentos')
      .upsert({ user_id: S.eu, data: d.dia, ...r, fechado_em: new Date().toISOString() }, { onConflict: 'user_id,data' }));
  });
  form.addEventListener('mudou', () => {
    descanso = ligado(form, 'descanso');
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
    falhou(e);
    return;
  }
  const chaves = [['placar', 'Placar do dia'], ['treinos', 'Treinos e passos'], ['agua', 'Água'], ['peso', 'Peso'], ['alimentacao', 'Alimentação']];
  const form = abrir(`O que eu mostro para ${artigoOutro()}`, `
    <div class="cartao">${chaves.map(([c, nome]) => interruptor(nome, c, atual[c], `data-manual data-chave="${c}"`)).join('')}</div>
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
    else mudou();
  }));
}
