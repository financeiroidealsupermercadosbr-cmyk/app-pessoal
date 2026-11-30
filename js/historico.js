// Histórico da Saúde: semana e mês. Leitura e desenho; as contas ficam em regras.js.
import * as R from './regras.js';
import { S, sb, ok, esc, hoje } from './base.js';
import { dupla } from './partes.js';
import { lerBalanco, balancoPeriodo, balancoCasalPeriodo } from './balanco.js';

const CARTAO = 'background: #FFFFFF; border: 1px solid #E3E8F0; border-radius: 14px;';

/** chave: "hist:eu|casal:semana|mes:recuo" */
export async function lerHistorico(chave) {
  const [, quem, tipo, recuo] = chave.split(':');
  const p = R.periodo(tipo, Number(recuo), hoje());
  if (quem === 'casal') {
    if (!S.casalId) return { p, tipo, fechamentos: [], chaves: [] };
    const [fechamentos, chaves, balanco] = await Promise.all([
      sb.rpc('placar_casal', { p_de: p.de, p_ate: p.ate }).then(ok),
      sb.from('compartilhamento').select('user_id,placar,treinos,peso,alimentacao').in('user_id', [S.eu, S.parceiroId]).then(ok),
      lerBalanco([S.eu, S.parceiroId], p.de, p.ate),
    ]);
    return { p, tipo, fechamentos, chaves, balanco };
  }
  const meu = (tabela, colunas) => sb.from(tabela).select(colunas).eq('user_id', S.eu);
  const noPeriodo = (tabela, colunas) => meu(tabela, colunas).gte('data', p.de).lte('data', p.ate);
  const [metas, nutricao, agua, atividade, treinos, pesos, balanco] = await Promise.all([
    meu('saude_metas', 'vigente_desde,kcal,agua_ml').lte('vigente_desde', p.ate).then(ok),
    noPeriodo('v_nutricao_dia', 'data,kcal,proteina_g,tem_estimativa').then(ok),
    noPeriodo('v_agua_dia', 'data,ml').then(ok),
    noPeriodo('atividade_dia', 'data,passos').then(ok),
    noPeriodo('treinos', 'data,modalidade,descricao,duracao_min').then(ok),
    noPeriodo('peso', 'data,kg,criado_em').then(ok),
    lerBalanco([S.eu], p.de, p.ate),
  ]);
  return { p, tipo, metas, nutricao, agua, atividade, treinos, pesos, balanco };
}

export function navegacao(p, recuo) {
  const seta = (v, rotulo, sinal, travada) =>
    `<button type="button" class="seta" data-acao="recuo" data-v="${v}" aria-label="${rotulo}"${travada ? ' disabled' : ''}>${sinal}</button>`;
  return `<div class="periodo">${seta(1, 'Anterior', '‹')}<span>${esc(p.nome)}</span>${seta(-1, 'Seguinte', '›', recuo === 0)}</div>`;
}

const cartao = (titulo, lado, miolo) => `<div style="${CARTAO} padding: 12px 14px; display: flex; flex-direction: column; gap: 10px">
  <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 8px"><span style="font-size: 14px; font-weight: 600">${titulo}</span><span class="suave">${lado}</span></div>
  ${miolo}
</div>`;

/** Barras de kcal contra a meta. Tocar na barra mostra o número. */
function barrasKcal(grupos) {
  const teto = Math.max(1, ...grupos.flatMap((g) => [g.kcal || 0, g.meta || 0])) * 1.08;
  const alt = (v) => Math.round((v / teto) * 100);
  return `<div class="barras" style="grid-template-columns: repeat(${grupos.length}, minmax(0, 1fr))">${grupos.map((g) => {
    const acima = g.meta && g.kcal > g.meta;
    const valor = g.kcal == null ? 'sem registro' : `${g.estimado ? '≈' : ''}${R.num(g.kcal)} kcal${g.meta ? ` · meta ${R.num(g.meta)}` : ''}`;
    return `<button type="button" class="coluna" data-acao="barra" data-v="${esc(`${g.longo}: ${valor}`)}" aria-label="${esc(`${g.longo}: ${valor}`)}">
      <span class="trilho">
        ${g.kcal ? `<span class="encher${!g.meta ? ' sem' : acima ? ' acima' : ''}" style="height: ${alt(g.kcal)}%"></span>` : ''}
        ${g.meta ? `<span class="meta-linha" style="bottom: ${alt(g.meta)}%"></span>` : ''}
      </span>
      <span class="rotulo">${g.nome}</span>
    </button>`;
  }).join('')}</div>
  <div class="suave" id="barra-valor" aria-live="polite">Toque numa barra para ver o número.</div>
  <div class="legenda"><span><i style="background: #1F5FBF"></i>dentro da meta</span><span><i style="background: #C2410C"></i>acima</span><span><i class="traco"></i>meta</span>${grupos.some((g) => g.kcal && !g.meta) ? '<span><i style="background: #8792A2"></i>sem meta na época</span>' : ''}</div>`;
}

/** Curva do peso no período. */
function curvaPeso(pontos, dias) {
  if (!pontos.length) return '<span class="suave">Sem peso registrado no período.</span>';
  const primeiro = pontos[0], ultimo = pontos.at(-1);
  const dif = Math.round((ultimo.kg - primeiro.kg) * 10) / 10;
  const resumo = `<span style="font-size: 18px; font-weight: 700">${R.num(ultimo.kg, 1, 2)} kg${pontos.length > 1 ? ` <span class="suave">${dif > 0 ? '+' : dif < 0 ? '−' : ''}${R.num(Math.abs(dif), 1)} no período</span>` : ''}</span>`;
  if (pontos.length < 2) return `${resumo}<span class="suave">Um registro só: ${R.dataCurta(primeiro.data)}.</span>`;
  const min = Math.min(...pontos.map((p) => p.kg)), max = Math.max(...pontos.map((p) => p.kg));
  const x = (d) => 6 + (dias.indexOf(d) / (dias.length - 1)) * 308;
  const y = (kg) => (max === min ? 35 : 62 - ((kg - min) / (max - min)) * 54);
  const xy = pontos.map((p) => [x(p.data).toFixed(1), y(p.kg).toFixed(1)]);
  return `${resumo}
    <svg class="curva" viewBox="0 0 320 70" role="img" aria-label="Peso de ${R.num(primeiro.kg, 1, 2)} a ${R.num(ultimo.kg, 1, 2)} kg">
      <polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#1F5FBF" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"></polyline>
      ${xy.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="4" fill="#1F5FBF" stroke="#FFFFFF" stroke-width="2"><title>${R.dataCurta(pontos[i].data)}: ${R.num(pontos[i].kg, 1, 2)} kg</title></circle>`).join('')}
    </svg>
    <div class="suave" style="display: flex; justify-content: space-between"><span>${R.dataCurta(primeiro.data)} · ${R.num(primeiro.kg, 1, 2)}</span><span>${R.dataCurta(ultimo.data)} · ${R.num(ultimo.kg, 1, 2)}</span></div>`;
}

export function historicoEu(d) {
  const { p, tipo } = d;
  const semana = tipo === 'semana';
  const porDia = (lista, campo) => new Map(lista.map((x) => [x.data, Number(x[campo] || 0)]));
  const kcal = porDia(d.nutricao, 'kcal');
  const prot = porDia(d.nutricao, 'proteina_g');
  const agua = porDia(d.agua, 'ml');
  const passos = new Map(d.atividade.filter((x) => x.passos != null).map((x) => [x.data, x.passos]));
  const estimados = new Set(d.nutricao.filter((x) => x.tem_estimativa).map((x) => x.data));
  const metaEm = (dia) => R.metaVigente(d.metas, dia)?.kcal || null;

  const grupos = R.fatias(tipo, p.dias).map((f) => {
    const comRefeicao = f.dias.filter((x) => kcal.has(x));
    return {
      ...f,
      kcal: R.media(comRefeicao.map((x) => kcal.get(x))),
      estimado: f.dias.some((x) => estimados.has(x)),
      meta: R.media((comRefeicao.length ? comRefeicao : f.dias).map(metaEm)),
      passos: R.media(f.dias.map((x) => passos.get(x))),
      agua: R.media(f.dias.map((x) => agua.get(x))),
      treinos: d.treinos.filter((t) => f.dias.includes(t.data)),
    };
  });

  const num = (v) => (v == null ? '—' : R.num(Math.round(v)));
  const treino = (g) => {
    if (!g.treinos.length) return '—';
    if (!semana) return String(g.treinos.length);
    const min = g.treinos.reduce((s, t) => s + (t.duracao_min || 0), 0);
    return min ? `✔ ${min} min` : '✔';
  };
  const tabela = `<table class="historico">
    <thead><tr><th>${semana ? 'Dia' : 'Semana'}</th><th>Passos</th><th>Água (L)</th><th>${semana ? 'Treino' : 'Treinos'}</th></tr></thead>
    <tbody>${grupos.map((g) => `<tr><th>${g.nome}${semana ? ` ${Number(g.dias[0].slice(8))}` : ''}</th><td>${num(g.passos)}</td><td>${g.agua == null ? '—' : R.litros(Math.round(g.agua))}</td><td>${treino(g)}</td></tr>`).join('')}</tbody>
  </table>`;

  const mKcal = R.media([...kcal.values()]);
  const mProt = R.media([...prot.values()]);
  const mPassos = R.media([...passos.values()]);
  const numero = (nome, valor, n) => `<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0"><span class="suave">${nome}</span><span style="font-size: 18px; font-weight: 700">${valor}</span><span style="font-size: 10px; color: #5B6577">${n} dia${n === 1 ? '' : 's'} com registro</span></div>`;
  const medias = semana ? '' : cartao('Média por dia', '', `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">
    ${numero('Calorias', mKcal == null ? '—' : num(mKcal), kcal.size)}
    ${numero('Proteína', mProt == null ? '—' : `${num(mProt)} g`, prot.size)}
    ${numero('Passos', num(mPassos), passos.size)}
  </div>`);

  return `${medias}
    ${balancoPeriodo(d.balanco, tipo, p)}
    ${cartao('Calorias', semana ? 'comidas por dia' : 'média por dia em cada semana', barrasKcal(grupos))}
    ${cartao('Passos, água e treino', `${d.treinos.length} treino${d.treinos.length === 1 ? '' : 's'}`, `${tabela}${semana ? '' : '<span class="suave">Passos e água: média por dia.</span>'}`)}
    ${cartao('Peso', '', curvaPeso(R.pesosPorDia(d.pesos), p.dias))}`;
}

const METAS = [['calorias', 'Calorias'], ['proteina', 'Proteína'], ['macros', 'Macros'], ['agua', 'Água'], ['treino', 'Treino']];

/** Só o que o placar_casal entrega: metas batidas. Sem números do outro. */
export function historicoCasal(d) {
  const { p, tipo } = d;
  const pessoas = dupla().map((x) => ({ ...x, ve: x.id === S.eu || !!d.chaves.find((c) => c.user_id === x.id)?.placar }));
  const visiveis = d.fechamentos.filter((f) => pessoas.some((x) => x.id === f.user_id && x.ve));
  const total = R.placarPeriodo(visiveis, pessoas[0].id, pessoas[1].id, p.dias);
  const lados = [total.a, total.b];
  const nomes = pessoas.map((x) => `<th style="color: ${esc(x.cor)}">${esc(x.nome)}</th>`).join('');
  const celula = (i, texto) => (pessoas[i].ve ? texto : '<small>não compartilhado</small>');
  const linha = (nome, fn) => `<tr><th>${nome}</th>${[0, 1].map((i) => `<td>${celula(i, fn(i))}</td>`).join('')}</tr>`;
  const tabela = (cabeca, linhas) => `<table class="historico"><thead><tr><th>${cabeca}</th>${nomes}</tr></thead><tbody>${linhas}</tbody></table>`;
  const fracao = (x) => (x.total ? `${x.batidas}/${x.total}` : '—');

  const porFatia = R.fatias(tipo, p.dias).map((f) => {
    const s = R.placarPeriodo(visiveis, pessoas[0].id, pessoas[1].id, f.dias);
    return linha(tipo === 'semana' ? `${f.nome} ${Number(f.dias[0].slice(8))}` : f.nome, (i) => fracao(i ? s.b : s.a));
  }).join('');

  return `${d.balanco ? balancoCasalPeriodo(d.balanco, d.chaves, tipo, p) : ''}
    ${cartao('Metas batidas', tipo === 'semana' ? 'por dia' : 'por semana', tabela(tipo === 'semana' ? 'Dia' : 'Semana', porFatia + linha('Total', (i) => fracao(lados[i]))))}
    ${cartao('Meta por meta', 'dias batidos / fechados', tabela('Meta', METAS.map(([k, n]) =>
      linha(n, (i) => (lados[i].porMeta[k] ? `${lados[i].porMeta[k].ok}/${lados[i].porMeta[k].total}` : '—'))).join('')))}
    ${cartao('Dias vencidos', '', tabela('', linha('Venceu', (i) => (pessoas.every((x) => x.ve) ? String(lados[i].venceu) : '—'))))}`;
}
