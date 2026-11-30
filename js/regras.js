// Contas e datas. Sem tela e sem banco, para poder testar sozinho.
export const FUSO = 'America/Sao_Paulo';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit' });

/** YYYY-MM-DD no fuso de São Paulo (nunca toISOString). */
export function dataSP(quando = new Date()) {
  const p = Object.fromEntries(fmtDia.formatToParts(new Date(quando)).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}
const utc = (d) => new Date(d + 'T12:00:00Z');
export function somaDias(d, n) {
  const x = utc(d);
  x.setUTCDate(x.getUTCDate() + n);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}-${String(x.getUTCDate()).padStart(2, '0')}`;
}
/** Segunda-feira da semana de d. */
export const segundaDe = (d) => somaDias(d, -((utc(d).getUTCDay() + 6) % 7));
export const inicioDoDiaSP = (d) => `${d}T00:00:00-03:00`;

export const dataCurta = (d) => `${utc(d).getUTCDate()} ${MESES_CURTOS[utc(d).getUTCMonth()]}`;
export const dataExtensoCurta = (d) => `${DIAS[utc(d).getUTCDay()]}, ${dataCurta(d)}`;

export const num = (v, min = 0, max = min) =>
  Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max });
export const litros = (ml) => num(ml / 1000, 1, 2);

/* ---------- Áreas e categorias (vêm do banco) ---------- */
export const CORES = [
  ['#6D28D9', '#F0E9FD'], ['#1D4ED8', '#E6EEFD'], ['#B4400C', '#FDEDE4'],
  ['#15803D', '#E5F5EA'], ['#BE185D', '#FCE8F1'], ['#475569', '#EAEEF3'],
];
export const fundoDa = (cor) => CORES.find((c) => c[0].toLowerCase() === String(cor).toLowerCase())?.[1] || '#EAEEF3';

export const semAcento = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
/** Chave gerada do nome: minúscula, sem acento, _ no lugar de espaço. */
export const chaveDe = (nome) =>
  semAcento(nome).toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30);

/** As minhas, na minha ordem; depois as do outro que eu não tenho (para itens compartilhados). */
export function juntarPorChave(linhas, eu) {
  const ordem = (a, b) => a.ordem - b.ordem || String(a.nome).localeCompare(String(b.nome));
  const minhas = linhas.filter((l) => l.dono_id === eu).sort(ordem);
  const outras = linhas.filter((l) => l.dono_id !== eu && !minhas.some((m) => m.chave === l.chave)).sort(ordem);
  return [...minhas, ...outras];
}

const siglaDe = (nome) => semAcento(nome).replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '??';

export function visualArea(areas, chave) {
  const a = areas.find((x) => x.chave === chave);
  if (a) return { nome: a.nome, sigla: a.sigla, fg: a.cor, bg: a.fundo || fundoDa(a.cor) };
  return { nome: chave.charAt(0).toUpperCase() + chave.slice(1).replace(/_/g, ' '), sigla: siglaDe(chave), fg: '#475569', bg: '#EAEEF3' };
}

/* ---------- Demandas ---------- */
export const feitaNaSemana = (d, hoje) => !!(d.feita && d.feita_em && dataSP(d.feita_em) >= segundaDe(hoje));
/** Pendente, ou feita nesta semana (some na segunda seguinte). */
export const visivel = (d, hoje) => !d.feita || feitaNaSemana(d, hoje);

export function placarSemana(demandas, hoje) {
  const x = demandas.filter((d) => feitaNaSemana(d, hoje)).length;
  const abertas = demandas.filter((d) => !d.feita && (d.quando === 'hoje' || d.quando === 'semana')).length;
  return { x, y: abertas + x };
}
export const pendentesNaAba = (demandas, aba) => demandas.filter((d) => !d.feita && d.quando === aba).length;

/** Blocos por área, na ordem da tabela de áreas. */
export function grupos(demandas, aba, hoje, areas) {
  const daAba = demandas.filter((d) => d.quando === aba && visivel(d, hoje));
  const ordem = areas.map((a) => a.chave);
  for (const d of daAba) if (!ordem.includes(d.area)) ordem.push(d.area);
  return ordem
    .map((area) => {
      const itens = daAba
        .filter((d) => d.area === area)
        .sort((a, b) =>
          (a.feita - b.feita) || (b.prioridade - a.prioridade) || String(a.criado_em).localeCompare(String(b.criado_em)));
      return {
        area,
        ...visualArea(areas, area),
        itens,
        // bloco todo compartilhado: avatares no título, como no protótipo; misturado: em cada item
        junto: itens.length > 0 && itens.every((d) => d.casal_id),
        pendentes: itens.filter((d) => !d.feita).length,
      };
    })
    .filter((g) => g.itens.length);
}

/* ---------- Metas ---------- */
export function visualMeta(m, areas, categorias) {
  if (m.categoria === 'trabalho') return visualArea(areas, m.area);
  if (m.categoria === 'saude') return visualArea(areas, 'saude');
  const c = categorias.find((x) => x.chave === m.categoria);
  const v = visualCategoria(categorias, m.categoria);
  return { ...v, sigla: m.categoria === 'pessoal' ? 'PS' : siglaDe(c?.nome || m.categoria) };
}

export function visualCategoria(categorias, chave) {
  const c = categorias.find((x) => x.chave === chave);
  const nome = c?.nome || chave.charAt(0).toUpperCase() + chave.slice(1).replace(/_/g, ' ');
  const cor = c?.cor || '#475569';
  return { nome, sigla: siglaDe(nome), fg: cor, bg: fundoDa(cor) };
}

export function progressoMeta(m, ligadas, treinosSemana) {
  let p = 0;
  if (m.fonte_auto === 'treinos_semana') p = m.alvo > 0 ? treinosSemana / m.alvo : 0;
  else if (m.alvo != null && Number(m.alvo) !== 0) p = Number(m.atual || 0) / Number(m.alvo);
  else if (ligadas.length) p = ligadas.filter((d) => d.feita).length / ligadas.length;
  return Math.max(0, Math.min(100, Math.round(p * 100)));
}

function textoData(prazo, hoje) {
  const x = utc(prazo);
  return prazo.slice(0, 4) === hoje.slice(0, 4)
    ? `${x.getUTCDate()}/${MESES_CURTOS[x.getUTCMonth()]}`
    : `${MESES_CURTOS[x.getUTCMonth()]}/${x.getUTCFullYear()}`;
}
export function textoPrazo(m, treinosSemana, hoje) {
  if (m.fonte_auto === 'treinos_semana') return `esta semana · ${treinosSemana} de ${num(m.alvo, 0, 2)}`;
  const partes = [m.prazo ? `até ${textoData(m.prazo, hoje)}` : 'sem prazo'];
  // contagem pequena aparece como "1 de 5"; porcentagem não repete o número ao lado
  if (m.alvo != null && Number(m.alvo) !== 0 && m.unidade !== '%') partes.push(`${num(m.atual, 0, 2)} de ${num(m.alvo, 0, 2)}`);
  return partes.join(' · ');
}

export function textoEmpurram(m, ligadas) {
  if (m.fonte_auto === 'treinos_semana') return 'Puxa do registro de treinos';
  const n = ligadas.filter((d) => !d.feita && (d.quando === 'hoje' || d.quando === 'semana')).length;
  if (n === 0) return 'Nenhuma demanda desta semana empurra esta meta';
  return n === 1 ? '1 demanda desta semana empurra esta meta' : `${n} demandas desta semana empurram esta meta`;
}

export function horizonte(metas) {
  const maior = metas.map((m) => m.prazo).filter(Boolean).sort().pop();
  if (!maior) return 'Seus objetivos';
  return `Até ${MESES[utc(maior).getUTCMonth()]} de ${utc(maior).getUTCFullYear()}`;
}

/* ---------- Saúde ---------- */
export const metaVigente = (metas, dia) =>
  metas.filter((m) => m.vigente_desde <= dia).sort((a, b) => b.vigente_desde.localeCompare(a.vigente_desde))[0] || null;

export const CIRCUNFERENCIA = 351.9;
export function anel(consumido, meta) {
  const restam = Math.round(meta - consumido);
  const acima = restam < 0;
  const fracao = meta > 0 ? Math.max(0, Math.min(1, consumido / meta)) : 0;
  return {
    numero: Math.abs(restam),
    rotulo: acima ? 'kcal acima' : 'kcal restantes',
    cor: acima ? '#C2410C' : '#1F5FBF',
    offset: acima ? 0 : Math.round(CIRCUNFERENCIA * (1 - fracao) * 10) / 10,
  };
}
export const pctBarra = (v, meta) => (meta > 0 ? Math.max(0, Math.min(100, Math.round((v / meta) * 100))) : 0);

/** Último peso e a diferença para o peso de 7 dias antes (ou o mais próximo antes disso). */
export function resumoPeso(pesos) {
  const lista = [...pesos].sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em)));
  const ultimo = lista[0];
  if (!ultimo) return null;
  const corte = somaDias(ultimo.data, -7);
  const antes = lista.find((p) => p.data <= corte);
  return { kg: Number(ultimo.kg), diff: antes ? Math.round((ultimo.kg - antes.kg) * 10) / 10 : null };
}

/**
 * As 5 metas do dia.
 * nutricao: linha de v_nutricao_dia (ou null). treino: último treino de hoje (ou null).
 */
export function fechamento({ meta, nutricao, aguaMl, treino, temRefeicao, descanso }) {
  const kcal = Number(nutricao?.kcal || 0);
  const prot = Number(nutricao?.proteina_g || 0);
  const carbo = Number(nutricao?.carbo_g || 0);
  const gord = Number(nutricao?.gordura_g || 0);
  const dentro = (v, alvo, folga) => alvo > 0 && Math.abs(v - alvo) <= alvo * folga + 1e-9;

  let okKcal = false;
  if (meta.kcal > 0) {
    if (meta.objetivo === 'perda') okKcal = kcal >= meta.kcal * 0.7 - 1e-9 && kcal <= meta.kcal;
    else if (meta.objetivo === 'ganho') okKcal = kcal >= meta.kcal;
    else okKcal = dentro(kcal, meta.kcal, 0.1);
  }
  const detalhe = {
    calorias: { ok: okKcal, valor: kcal, alvo: meta.kcal ?? null },
    proteina: { ok: meta.proteina_g > 0 && prot >= meta.proteina_g, valor: prot, alvo: meta.proteina_g ?? null },
    macros: { ok: dentro(carbo, meta.carbo_g, 0.15) && dentro(gord, meta.gordura_g, 0.15), carbo, gordura: gord },
    agua: { ok: meta.agua_ml > 0 && aguaMl >= meta.agua_ml, valor: aguaMl, alvo: meta.agua_ml ?? null },
    treino: { ok: !descanso && !!treino, valor: treino ? treino.duracao_min ?? null : null, descanso: !!descanso },
  };
  const contam = ['calorias', 'proteina', 'macros', 'agua', ...(descanso ? [] : ['treino'])];
  const batidas = contam.filter((k) => detalhe[k].ok).length;
  return {
    detalhe,
    metas_batidas: batidas,
    metas_total: contam.length,
    completo: !!temRefeicao,
    resumo: `${batidas} de ${contam.length} metas`,
  };
}

/* ---------- Hábitos ---------- */
/** "Na cama até 23h" vale para a noite anterior. */
export const ehSono = (nome) => semAcento(nome).toLowerCase().trim() === 'na cama ate 23h';
export const dataDoHabito = (h, dia) => (ehSono(h.nome) ? somaDias(dia, -1) : dia);
export const feitosNaSemana = (registros, habitoId, dia) =>
  registros.filter((r) => r.habito_id === habitoId && r.data >= segundaDe(dia) && r.data <= dia).length;

/* ---------- Corpo ---------- */
export const ATIVIDADES = [
  ['sedentario', 'Sedentário', 1200], ['leve', 'Leve', 1375], ['moderado', 'Moderado', 1465],
  ['ativo', 'Ativo', 1550], ['muito_ativo', 'Muito ativo', 1725],
]; // fator em milésimos, para arredondar igual ao banco

/**
 * Mesma conta da view v_corpo, para mostrar ao vivo na folha antes de salvar.
 * O carboidrato é o que sobra das calorias. Devolve null se faltar algum dado.
 */
export function sugestao({ sexo, idade, altura, atividade, peso, objetivo = 'manutencao' }) {
  const fator = ATIVIDADES.find((a) => a[0] === atividade)?.[2];
  if (!['M', 'F'].includes(sexo) || !fator || !(idade >= 10 && idade <= 100) || !(altura >= 120 && altura <= 230) || !(peso >= 30 && peso <= 300)) return null;
  const pesoC = Math.round(peso * 100); // centésimos de kg
  const tmb = Math.round((1000 * pesoC + 625 * Math.round(altura * 100)) / 10000 - 5 * idade + (sexo === 'M' ? 5 : -161));
  const gasto = Math.round((tmb * fator) / 1000);
  const alvo = objetivo === 'perda' ? Math.max(gasto - 500, tmb) : objetivo === 'ganho' ? gasto + 300 : gasto;
  const kcal = Math.round(alvo / 10) * 10;
  const porKg = objetivo === 'perda' ? (sexo === 'M' ? 20 : 18) : objetivo === 'ganho' ? 18 : 16;
  const proteina = Math.round((pesoC * porKg) / 1000);
  const gordura = Math.round((pesoC * 8) / 1000);
  const carbo = Math.max(0, Math.round((kcal - 4 * proteina - 9 * gordura) / 4));
  return { tmb, gasto, kcal, proteina, gordura, carbo };
}

/** Meta sugerida quando difere 100 kcal ou mais da vigente; senão null. A meta nunca muda sozinha. */
export function revisaoSugerida(meta, kcalSugerida) {
  if (!meta?.kcal || !kcalSugerida) return null;
  return Math.abs(Number(kcalSugerida) - meta.kcal) >= 100 ? Number(kcalSugerida) : null;
}

/* ---------- Refeições e alimentos ---------- */
const fmtHora = new Intl.DateTimeFormat('en-GB', { timeZone: FUSO, hour: '2-digit', hourCycle: 'h23' });
export const horaSP = (quando = new Date()) => Number(fmtHora.format(new Date(quando)));
/** Até 10h café, 10–15h almoço, 15–19h lanche, depois jantar. */
export const tipoRefeicao = (hora) => (hora < 10 ? 'cafe' : hora < 15 ? 'almoco' : hora < 19 ? 'lanche' : 'jantar');
export const NOMES_REFEICAO = { cafe: 'Café', almoco: 'Almoço', lanche: 'Lanche', jantar: 'Jantar', outro: 'Outro' };

const casa1 = (v) => Math.round(v * 10) / 10;
export const somaItens = (itens, campo) => itens.reduce((s, i) => s + Number(i[campo] || 0), 0);

/** Valores do rótulo (por porção) convertidos para 100 g. */
export const por100 = (valor, porcaoG) => (valor == null || !(porcaoG > 0) ? null : casa1((valor * 100) / porcaoG));

/** Macros de uma quantidade em gramas de um alimento da tabela "alimentos". */
export function nutrientes(alimento, gramas) {
  const v = (x) => casa1((Number(x || 0) * gramas) / 100);
  return {
    kcal: Math.round((Number(alimento.kcal_100g || 0) * gramas) / 100),
    proteina_g: v(alimento.proteina_100g),
    carbo_g: v(alimento.carbo_100g),
    gordura_g: v(alimento.gordura_100g),
    fibra_g: alimento.fibra_100g == null ? null : v(alimento.fibra_100g),
  };
}

/** Resposta do Open Food Facts -> linha de "alimentos", ou null se vier sem nome ou sem kcal. */
export function doOpenFoodFacts(codigo, resposta) {
  const p = resposta?.product;
  if (!p) return null;
  const n = p.nutriments || {};
  const val = (k) => (n[k] == null || n[k] === '' || !Number.isFinite(Number(n[k])) ? null : casa1(Number(n[k])));
  const nome = String(p.product_name_pt || p.product_name || '').trim();
  const kcal = val('energy-kcal_100g');
  if (!nome || kcal == null) return null;
  const porcao = Number(p.serving_quantity);
  return {
    codigo_barras: codigo,
    nome: nome.slice(0, 120),
    marca: String(p.brands || '').split(',')[0].trim().slice(0, 60) || null,
    porcao_g: porcao > 0 ? porcao : null,
    kcal_100g: kcal,
    proteina_100g: val('proteins_100g'),
    carbo_100g: val('carbohydrates_100g'),
    gordura_100g: val('fat_100g'),
    fibra_100g: val('fiber_100g'),
    fonte: 'openfoodfacts',
    conferido: false,
  };
}

/* ---------- Treino ---------- */
/** 1 = segunda ... 7 = domingo. */
export const diaSemana = (d) => ((utc(d).getUTCDay() + 6) % 7) + 1;
export const DIAS_PLANO = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];

/* ---------- Histórico ---------- */
/** Semana (segunda a domingo) ou mês do calendário; recuo 0 = o atual, 1 = o anterior... */
export function periodo(tipo, recuo, hoje) {
  let de, ate, nome;
  if (tipo === 'semana') {
    de = somaDias(segundaDe(hoje), -7 * recuo);
    ate = somaDias(de, 6);
    nome = `${dataCurta(de)} a ${dataCurta(ate)}`;
  } else {
    const x = utc(`${hoje.slice(0, 7)}-01`);
    x.setUTCMonth(x.getUTCMonth() - recuo);
    const ano = x.getUTCFullYear(), mes = x.getUTCMonth();
    de = `${ano}-${String(mes + 1).padStart(2, '0')}-01`;
    ate = somaDias(de, new Date(Date.UTC(ano, mes + 1, 0)).getUTCDate() - 1);
    nome = `${MESES[mes].charAt(0).toUpperCase()}${MESES[mes].slice(1)} ${ano}`;
  }
  const dias = [];
  for (let d = de; d <= ate; d = somaDias(d, 1)) dias.push(d);
  return { de, ate, nome, dias };
}

/** Grupos de dias: na semana, um por dia; no mês, um por semana (cortada nas bordas do mês). */
export function fatias(tipo, dias) {
  if (tipo === 'semana') {
    return dias.map((d) => ({ nome: DIAS[utc(d).getUTCDay()].slice(0, 3), longo: dataExtensoCurta(d), dias: [d] }));
  }
  const semanas = [];
  for (const d of dias) {
    const s = segundaDe(d);
    if (semanas.at(-1)?.segunda !== s) semanas.push({ segunda: s, dias: [] });
    semanas.at(-1).dias.push(d);
  }
  return semanas.map((s) => {
    const a = Number(s.dias[0].slice(8)), b = Number(s.dias.at(-1).slice(8));
    return { nome: a === b ? `${a}` : `${a}–${b}`, longo: `${dataCurta(s.dias[0])} a ${dataCurta(s.dias.at(-1))}`, dias: s.dias };
  });
}

/** Média só dos dias com registro; null quando não há nenhum. */
export function media(valores) {
  const v = valores.filter((x) => x != null).map(Number);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

/** O último peso de cada dia, em ordem de data. */
export function pesosPorDia(pesos) {
  const porDia = new Map();
  for (const p of [...pesos].sort((a, b) => a.data.localeCompare(b.data) || String(a.criado_em).localeCompare(String(b.criado_em)))) {
    porDia.set(p.data, Number(p.kg));
  }
  return [...porDia].map(([data, kg]) => ({ data, kg }));
}

/** Dias vencidos e metas batidas de cada um no período (só dias em que os dois fecharam contam vitória). */
export function placarPeriodo(fechamentos, idA, idB, dias) {
  const de = (id, d) => fechamentos.find((f) => f.user_id === id && f.data === d);
  const soma = (id) => {
    const l = dias.map((d) => de(id, d)).filter(Boolean);
    const porMeta = {};
    for (const f of l) {
      for (const [k, v] of Object.entries(f.detalhe || {})) {
        if (k === 'treino' && v.descanso) continue;
        porMeta[k] ||= { ok: 0, total: 0 };
        porMeta[k].total++;
        if (v.ok) porMeta[k].ok++;
      }
    }
    return { fechados: l.length, batidas: l.reduce((s, f) => s + f.metas_batidas, 0), total: l.reduce((s, f) => s + f.metas_total, 0), porMeta };
  };
  const venceu = { a: 0, b: 0 };
  for (const d of dias) {
    const v = vencedor(de(idA, d), de(idB, d));
    if (v === 'a' || v === 'b') venceu[v]++;
  }
  return { a: { ...soma(idA), venceu: venceu.a }, b: { ...soma(idB), venceu: venceu.b } };
}

/* ---------- Balanço ---------- */
const kcalOuNada = (v) => (v == null || !(Number(v) >= 0) ? null : Math.round(Number(v)));
/**
 * saldo = gasto − comido (positivo = déficit). Gasto medido do dia; sem ele, o estimado.
 * cor: dentro (déficit e até a meta), fora (superávit ou acima da meta), sem (nada registrado).
 */
export function balancoDia({ medido, estimado, comido, meta }) {
  const m = kcalOuNada(medido) || null;
  const gasto = m ?? (kcalOuNada(estimado) || null);
  const c = kcalOuNada(comido);
  const saldo = gasto == null || c == null ? null : gasto - c;
  const acimaDaMeta = c != null && meta > 0 && c > meta;
  let cor = 'sem';
  if (c != null) {
    if ((saldo != null && saldo < 0) || acimaDaMeta) cor = 'fora';
    else if (saldo != null || meta > 0) cor = 'dentro';
  }
  return { gasto, medido: m != null, comido: c, saldo, acimaDaMeta, cor };
}

/** Total e média só dos dias com refeição registrada. */
export function resumoBalanco(dias) {
  const com = dias.filter((d) => d.comido != null);
  const saldos = com.filter((d) => d.saldo != null).map((d) => d.saldo);
  const total = saldos.length ? saldos.reduce((a, b) => a + b, 0) : null;
  return {
    comRegistro: com.length,
    dentro: com.filter((d) => d.cor === 'dentro').length,
    total,
    media: total == null ? null : Math.round(total / saldos.length),
    mediaComido: com.length ? Math.round(com.reduce((s, d) => s + d.comido, 0) / com.length) : null,
  };
}

/* ---------- Casal ---------- */
const nota = (f) => (f && f.metas_total > 0 ? f.metas_batidas / f.metas_total : 0);

/** 'a', 'b', 'empate' ou null (algum dos dois não fechou). */
export function vencedor(a, b) {
  if (!a || !b) return null;
  const x = nota(a), y = nota(b);
  if (Math.abs(x - y) < 1e-9) return 'empate';
  return x > y ? 'a' : 'b';
}

export function diasVencidos(fechamentos, idA, idB, hoje) {
  let a = 0, b = 0, contados = 0, dias = 0;
  for (let d = segundaDe(hoje); d <= hoje; d = somaDias(d, 1)) {
    dias++;
    const v = vencedor(
      fechamentos.find((f) => f.user_id === idA && f.data === d),
      fechamentos.find((f) => f.user_id === idB && f.data === d));
    if (!v) continue;
    contados++;
    if (v === 'a') a++;
    if (v === 'b') b++;
  }
  return { a, b, contados, dias };
}

/**
 * Texto embaixo do ✔ / – na tabela. mostrar = chaves de quem é dono do dado.
 * Com a chave desligada o banco manda só {ok, descanso}: aparece "não compartilhado".
 */
export function valorCelula(linha, detalhe, mostrar) {
  const d = detalhe?.[linha];
  if (!d) return '';
  if (linha === 'treino' && d.descanso) return 'descanso';
  const chave = linha === 'agua' ? 'agua' : linha === 'treino' ? 'treinos' : 'alimentacao';
  if (!mostrar[chave] || !((linha === 'macros' ? 'carbo' : 'valor') in d)) return 'não compartilhado';
  if (linha === 'calorias') return num(d.valor);
  if (linha === 'proteina') return d.ok || d.alvo == null ? `${num(d.valor)} g` : `${num(d.valor)}/${num(d.alvo)} g`;
  if (linha === 'macros') return d.ok ? 'no alvo' : 'fora';
  if (linha === 'agua') return d.ok || d.alvo == null ? `${litros(d.valor)} L` : `${litros(d.valor)}/${litros(d.alvo)} L`;
  return d.valor ? `${num(d.valor)} min` : '';
}
