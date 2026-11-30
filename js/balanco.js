// Balanço: o que gastou menos o que comeu. Leitura e desenho; a conta fica em regras.js.
import * as R from './regras.js';
import { S, sb, ok, esc, hoje } from './base.js';
import { dupla } from './partes.js';

const CARTAO = 'background: #FFFFFF; border: 1px solid #E3E8F0; border-radius: 14px;';
const VERDE = '#15803D', LARANJA = '#C2410C', AZUL = '#1F5FBF', CINZA = '#8792A2';

const cartao = (titulo, lado, miolo) => `<div data-balanco style="${CARTAO} padding: 12px 14px; display: flex; flex-direction: column; gap: 10px">
  <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 8px"><span style="font-size: 14px; font-weight: 600">${titulo}</span><span class="suave">${lado}</span></div>
  ${miolo}
</div>`;

const nomeSaldo = (v) => (v < 0 ? 'superávit' : 'déficit');
const textoSaldo = (v) => `${nomeSaldo(v)} ${R.num(Math.abs(v))}`;

/* ---------- Dia (Eu) ---------- */
export function cartaoBalancoDia(d) {
  const b = R.balancoDia({
    medido: d.gastoMedido,
    estimado: d.vcorpo?.gasto_kcal,
    comido: d.nutricao?.kcal,
    meta: d.meta?.kcal,
  });
  const coluna = (nome, valor, nota, cor = '#0F172A') => `<div style="display: flex; flex-direction: column; gap: 2px; min-width: 0">
    <span class="suave">${nome}</span>
    <span style="font-size: 18px; font-weight: 700; color: ${cor}">${valor}</span>
    <span style="font-size: 10px; color: #5B6577">${nota}</span>
  </div>`;
  return cartao('Balanço', 'até agora', `<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">
    ${coluna('Gasto', b.gasto == null ? '—' : R.num(b.gasto), b.gasto == null ? 'sem dados' : b.medido ? 'medido' : 'estimado')}
    ${coluna('Comido', b.comido == null ? '—' : `${d.nutricao?.tem_estimativa ? '≈' : ''}${R.num(b.comido)}`, b.comido == null ? 'sem refeição' : 'kcal')}
    ${coluna(b.saldo == null ? 'Diferença' : b.saldo < 0 ? 'Superávit' : 'Déficit', b.saldo == null ? '—' : R.num(Math.abs(b.saldo)), b.saldo == null ? '' : 'kcal', b.saldo == null ? CINZA : b.saldo < 0 ? LARANJA : AZUL)}
  </div>`);
}

/* ---------- Leitura ---------- */
/** Dados do balanço de uma ou das duas pessoas. O banco só entrega o que cada um liberou. */
export async function lerBalanco(ids, de, ate) {
  const doPeriodo = (tabela, colunas) => sb.from(tabela).select(colunas).in('user_id', ids).gte('data', de).lte('data', ate).then(ok);
  const [metas, nutricao, atividade, corpos] = await Promise.all([
    sb.from('saude_metas').select('user_id,vigente_desde,kcal').in('user_id', ids).lte('vigente_desde', ate).then(ok),
    doPeriodo('v_nutricao_dia', 'user_id,data,kcal,tem_estimativa'),
    doPeriodo('atividade_dia', 'user_id,data,kcal_total'),
    sb.from('v_corpo').select('user_id,gasto_kcal').in('user_id', ids).then(ok),
  ]);
  return { metas, nutricao, atividade, corpos };
}

/** Os dias de uma pessoa; chaves = o que ela libera (null quando sou eu). */
function diasDe(id, b, dias, chaves) {
  const meu = id === S.eu;
  const ver = (chave) => meu || !!chaves?.[chave];
  const metas = ver('alimentacao') ? b.metas.filter((m) => m.user_id === id) : [];
  const gastoCorpo = ver('peso') ? b.corpos.find((c) => c.user_id === id)?.gasto_kcal : null;
  const hj = hoje();
  return dias.map((data) => {
    const n = ver('alimentacao') ? b.nutricao.find((x) => x.user_id === id && x.data === data) : null;
    const a = ver('treinos') ? b.atividade.find((x) => x.user_id === id && x.data === data) : null;
    const futuro = data > hj;
    return {
      data,
      estimado: !!n?.tem_estimativa,
      ...R.balancoDia({
        medido: a?.kcal_total,
        estimado: futuro ? null : gastoCorpo,
        comido: n?.kcal,
        meta: R.metaVigente(metas, data)?.kcal,
      }),
    };
  });
}

/* ---------- Semana e mês (Eu) ---------- */
const COR = { dentro: VERDE, fora: LARANJA, sem: CINZA };
const SINAL = { dentro: '✔', fora: '⚠', sem: '' };

function linha(nome, cor, sinal, texto, nota, fracao) {
  return `<div class="saldo" data-cor="${cor}">
    <span class="saldo-nome">${nome}</span>
    <span class="saldo-trilho"><span style="width: ${fracao}%; background: ${COR[cor]}"></span></span>
    <span class="saldo-texto" style="color: ${cor === 'sem' ? CINZA : COR[cor]}">${sinal ? `${sinal} ` : ''}${texto}${nota ? `<small>${nota}</small>` : ''}</span>
  </div>`;
}

export function balancoPeriodo(b, tipo, p) {
  const dias = diasDe(S.eu, b, p.dias);
  const semana = tipo === 'semana';
  const grupos = R.fatias(tipo, p.dias).map((f) => {
    const l = dias.filter((d) => f.dias.includes(d.data));
    return { ...f, ...R.resumoBalanco(l), dia: l[0] };
  });
  const teto = Math.max(1, ...grupos.map((g) => Math.abs((semana ? g.dia.saldo : g.total) ?? 0)));
  const fracao = (v) => (v == null ? 0 : Math.max(3, Math.round((Math.abs(v) / teto) * 100)));

  const linhas = grupos.map((g) => {
    if (semana) {
      const d = g.dia;
      const nome = `${g.nome} ${Number(g.dias[0].slice(8))}`;
      if (d.cor === 'sem') return linha(nome, 'sem', '', 'sem registro', '', 0);
      const texto = d.saldo == null ? `${R.num(d.comido)} comidas` : textoSaldo(d.saldo);
      const nota = [d.data === hoje() ? 'até agora' : '', d.acimaDaMeta && (d.saldo == null || d.saldo >= 0) ? 'acima da meta' : ''].filter(Boolean).join(' · ');
      return linha(nome, d.cor, SINAL[d.cor], texto, nota, fracao(d.saldo));
    }
    if (!g.comRegistro) return linha(g.nome, 'sem', '', 'sem registro', '', 0);
    const cor = g.total == null ? 'sem' : g.total < 0 ? 'fora' : 'dentro';
    return linha(g.nome, cor, SINAL[cor], g.total == null ? '—' : textoSaldo(g.total), `${g.dentro} de ${g.comRegistro} dentro`, fracao(g.total));
  }).join('');

  const t = R.resumoBalanco(dias);
  const item = (nome, valor) => `<div class="dado"><span>${nome}</span><div>${valor}</div></div>`;
  const rodape = !t.comRegistro ? '' : `
    ${item(semana ? 'Total da semana' : 'Total do mês', t.total == null ? '—' : `<b style="color: ${t.total < 0 ? LARANJA : VERDE}">${nomeSaldo(t.total)} acumulado de ${R.num(Math.abs(t.total))} kcal</b>`)}
    ${item('Média por dia', t.media == null ? '—' : `${textoSaldo(t.media)} kcal`)}
    ${semana ? '' : item('Calorias comidas, média', `${R.num(t.mediaComido)} kcal`)}
    ${item('Dentro da dieta', `${t.dentro} de ${t.comRegistro} dia${t.comRegistro > 1 ? 's' : ''}`)}`;
  const estimado = dias.some((d) => d.saldo != null && !d.medido)
    ? '<span class="suave">Dia sem gasto medido usa o gasto estimado atual.</span>' : '';
  return cartao('Balanço', semana ? 'gasto − comido' : 'por semana', `<div style="display: flex; flex-direction: column; gap: 6px">${linhas}</div>${rodape}${estimado}`);
}

/* ---------- Casal ---------- */
function pessoasDoCasal(chaves) {
  return dupla().map((x) => {
    const c = x.id === S.eu ? null : chaves.find((k) => k.user_id === x.id) || {};
    // sem a alimentação, ou sem nenhuma fonte de gasto, não há o que comparar
    return { ...x, chaves: c, ve: !c || (!!c.alimentacao && (!!c.treinos || !!c.peso)) };
  });
}
const NAO = '<small>não compartilhado</small>';
const celulaSaldo = (v, semRegistro) => (v == null
  ? `<small>${semRegistro ? 'sem registro' : 'sem gasto'}</small>`
  : `<span style="color: ${v < 0 ? LARANJA : VERDE}">${v < 0 ? '⚠' : '✔'} ${textoSaldo(v)}</span>`);

function tabela(pessoas, primeira, linhas) {
  return `<table class="historico saldos"><thead><tr><th>${primeira}</th>${pessoas.map((x) => `<th style="color: ${esc(x.cor)}">${esc(x.nome)}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table>`;
}

export function balancoCasalDia(b, chaves, dia) {
  const pessoas = pessoasDoCasal(chaves);
  const celulas = pessoas.map((x) => {
    if (!x.ve) return `<td>${NAO}</td>`;
    const [d] = diasDe(x.id, b, [dia], x.chaves);
    return `<td>${celulaSaldo(d.saldo, d.comido == null)}</td>`;
  }).join('');
  return cartao('Balanço de hoje', 'gasto − comido', tabela(pessoas, '', `<tr><th>kcal</th>${celulas}</tr>`));
}

export function balancoCasalPeriodo(b, chaves, tipo, p) {
  const pessoas = pessoasDoCasal(chaves);
  const dias = pessoas.map((x) => (x.ve ? diasDe(x.id, b, p.dias, x.chaves) : []));
  const celulas = (filtro) => pessoas.map((x, i) => {
    if (!x.ve) return `<td>${NAO}</td>`;
    const r = R.resumoBalanco(dias[i].filter(filtro));
    return `<td>${celulaSaldo(r.total, !r.comRegistro)}</td>`;
  }).join('');
  const linhas = R.fatias(tipo, p.dias).map((f) =>
    `<tr><th>${f.nome}${tipo === 'semana' ? ` ${Number(f.dias[0].slice(8))}` : ''}</th>${celulas((d) => f.dias.includes(d.data))}</tr>`).join('');
  return cartao('Balanço', 'gasto − comido', tabela(pessoas, tipo === 'semana' ? 'Dia' : 'Semana', `${linhas}<tr><th>Total</th>${celulas(() => true)}</tr>`));
}
