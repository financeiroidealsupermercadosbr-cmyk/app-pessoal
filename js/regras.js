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

/* ---------- Demandas ---------- */
export const AREAS = {
  sistema: { nome: 'Sistema', sigla: 'SI', fg: '#6D28D9', bg: '#F0E9FD' },
  lojas: { nome: 'Lojas', sigla: 'LJ', fg: '#1D4ED8', bg: '#E6EEFD' },
  casa: { nome: 'Casa', sigla: 'CS', fg: '#B4400C', bg: '#FDEDE4' },
  saude: { nome: 'Saúde', sigla: 'SD', fg: '#15803D', bg: '#E5F5EA' },
  relacionamento: { nome: 'Relacionamento', sigla: 'RL', fg: '#BE185D', bg: '#FCE8F1' },
  metas: { nome: 'Metas', sigla: 'MT', fg: '#4B5563', bg: '#ECEEF2' },
};

export const feitaNaSemana = (d, hoje) => !!(d.feita && d.feita_em && dataSP(d.feita_em) >= segundaDe(hoje));
/** Pendente, ou feita nesta semana (some na segunda seguinte). */
export const visivel = (d, hoje) => !d.feita || feitaNaSemana(d, hoje);

export function placarSemana(demandas, hoje) {
  const x = demandas.filter((d) => feitaNaSemana(d, hoje)).length;
  const abertas = demandas.filter((d) => !d.feita && (d.quando === 'hoje' || d.quando === 'semana')).length;
  return { x, y: abertas + x };
}
export const pendentesNaAba = (demandas, aba) => demandas.filter((d) => !d.feita && d.quando === aba).length;

/** Demanda compartilhada com o casal vai para o bloco Casa. */
export const blocoDe = (d) => (d.casal_id ? 'casa' : d.area);

export function grupos(demandas, aba, hoje) {
  const daAba = demandas.filter((d) => d.quando === aba && visivel(d, hoje));
  return Object.keys(AREAS)
    .map((area) => {
      const itens = daAba
        .filter((d) => blocoDe(d) === area)
        .sort((a, b) =>
          (a.feita - b.feita) || (b.prioridade - a.prioridade) || String(a.criado_em).localeCompare(String(b.criado_em)));
      return {
        area,
        ...AREAS[area],
        itens,
        junto: area === 'casa' && itens.some((d) => d.casal_id),
        pendentes: itens.filter((d) => !d.feita).length,
      };
    })
    .filter((g) => g.itens.length);
}

/* ---------- Metas ---------- */
export function visualMeta(m) {
  if (m.categoria === 'pessoal' && ['sistema', 'relacionamento', 'metas'].includes(m.area)) {
    return { sigla: 'PS', fg: '#BE185D', bg: '#FCE8F1' };
  }
  if (m.categoria === 'saude') return AREAS.saude;
  return AREAS[m.area] || AREAS.sistema;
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
  if (n === 0) return 'Nenhuma demanda desta semana';
  if (n === 1) return '1 demanda desta semana';
  return `${n} demandas desta semana empurram esta meta`;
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

/**
 * Meta sugerida nova, ou null. Só avisa quando há pesagem registrada depois da meta vigente
 * e a diferença é de 100 kcal ou mais. A meta nunca muda sozinha.
 */
export function revisaoSugerida(meta, kcalSugerida, pesos) {
  if (!meta?.kcal || !kcalSugerida) return null;
  if (Math.abs(Number(kcalSugerida) - meta.kcal) < 100) return null;
  const pesouDepois = pesos.some((p) => new Date(p.criado_em) > new Date(meta.criado_em));
  return pesouDepois ? Number(kcalSugerida) : null;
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

/** Texto embaixo do ✔ / – na tabela. mostrar = chaves de quem é dono do dado. */
export function valorCelula(linha, detalhe, mostrar) {
  const d = detalhe?.[linha];
  if (!d) return '';
  if (linha === 'calorias') return mostrar.alimentacao ? num(d.valor) : '';
  if (linha === 'proteina') {
    if (!mostrar.alimentacao) return '';
    return d.ok || d.alvo == null ? `${num(d.valor)} g` : `${num(d.valor)}/${num(d.alvo)} g`;
  }
  if (linha === 'macros') return mostrar.alimentacao ? (d.ok ? 'no alvo' : 'fora') : '';
  if (linha === 'agua') {
    if (!mostrar.agua) return '';
    return d.ok || d.alvo == null ? `${litros(d.valor)} L` : `${litros(d.valor)}/${litros(d.alvo)} L`;
  }
  if (d.descanso) return 'descanso';
  if (!mostrar.treinos) return '';
  return d.valor ? `${num(d.valor)} min` : '';
}
