// As telas. O markup e os estilos inline vêm do protótipo.
import * as R from './regras.js';
import * as I from './icones.js';
import { S, esc, hoje } from './base.js';
import { dupla, bolinhas, selo, anelPassos, DUAS_LINHAS } from './partes.js';
import { faixaHabitos } from './habitos.js';
import { navegacao, historicoEu, historicoCasal } from './historico.js';
import { cartaoBalancoDia, balancoCasalDia } from './balanco.js';

const F = 'font-family: Inter, system-ui, sans-serif;';
const CARTAO = 'background: #FFFFFF; border: 1px solid #E3E8F0; border-radius: 14px;';

function cabecalho(linha, titulo, direita, base = 20) {
  return `<div class="topo-seguro" style="background: #1F5FBF; color: #FFFFFF; padding: 24px 20px ${base}px; display: flex; align-items: flex-end; justify-content: space-between">
    <div style="display: flex; flex-direction: column; gap: 4px">
      <span style="font-size: 13px; color: #DCE7FA">${esc(linha)}</span>
      <span style="font-size: 24px; font-weight: 700">${esc(titulo)}</span>
    </div>
    ${direita}
  </div>`;
}

/* ---------- Barra de baixo ---------- */
function nav(estiloNav) {
  const item = (tela, icone, nome) => {
    const ativo = S.tela === tela;
    return `<button type="button" class="item-nav" data-acao="tela" data-v="${tela}"${ativo ? ' aria-current="page"' : ''} style="${F} height: 50px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; color: ${ativo ? '#1F5FBF' : '#5B6577'}; font-size: 12px; font-weight: ${ativo ? 600 : 500}">${icone}${nome}</button>`;
  };
  return `<nav style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr))${estiloNav}">
    ${item('demandas', I.navDemandas, 'Demandas')}${item('metas', I.navMetas, 'Metas')}${item('saude', I.navSaude, 'Saúde')}
  </nav>`;
}

export function rodape() {
  if (S.tela !== 'demandas') return nav('; background: #FFFFFF; border-top: 1px solid #E3E8F0; padding: 6px 0 10px');
  return `<div style="background: #FFFFFF; border-top: 1px solid #E3E8F0; padding: 10px 16px 6px; display: flex; flex-direction: column; gap: 6px">
    <form id="form-anotar" style="display: flex; gap: 8px; margin: 0" autocomplete="off">
      <input id="anotar" maxlength="300" enterkeyhint="done" aria-label="Anotar demanda" placeholder="Anotar demanda…" style="flex-grow: 1; width: 0; min-width: 0; height: 44px; border-radius: 12px; border: 1px solid #D5DCE6; background: #F7F9FC; padding: 0 14px; ${F} font-size: 15px; color: #0F172A">
      <button type="submit" aria-label="Adicionar" style="width: 44px; height: 44px; flex-shrink: 0; border-radius: 12px; border: 0; background: #1F5FBF; color: #FFFFFF; display: flex; align-items: center; justify-content: center">${I.mais}</button>
    </form>
    ${nav('')}
  </div>`;
}

function segmentos(lista, atual, acao, altura, fonte) {
  return `<div style="padding: 16px 16px 0">
    <div style="display: grid; grid-template-columns: repeat(${lista.length}, minmax(0, 1fr)); gap: 4px; background: #E3E8F0; border-radius: 12px; padding: 4px">
      ${lista.map(([v, nome]) => {
        const s = v === atual;
        return `<button type="button" data-acao="${acao}" data-v="${esc(v)}" aria-pressed="${s}" style="height: ${altura}px; border: 0; border-radius: 9px; background: ${s ? '#FFFFFF' : 'transparent'}; color: ${s ? '#0F172A' : '#4A5568'}; ${F} font-size: ${fonte}px; font-weight: ${s ? 600 : 500}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis${s ? '; box-shadow: 0 1px 2px rgba(15,23,42,0.12)' : ''}">${esc(nome)}</button>`;
      }).join('')}
    </div>
  </div>`;
}

const vazio = (t) => `<div class="vazio">${t}</div>`;
const seletorPeriodo = () => segmentos([['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']], S.periodo, 'periodo', 34, 13);

/* ---------- Demandas ---------- */
/** Principal com passos: anel no lugar do check, próximo passo e contagem. */
function itemComPassos(d, avatarNoItem) {
  const n = d.passos.filter((p) => p.feita).length;
  const proximo = d.passos.find((p) => !p.feita);
  const tit = d.feita ? 'color: #8792A2; text-decoration: line-through' : 'color: #0F172A';
  return `<div role="button" tabindex="0" data-acao="ver-demanda" data-v="${d.id}" style="display: flex; align-items: center; gap: 10px; margin-left: -2px">
    ${anelPassos(n, d.passos.length)}
    <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
      <span style="font-size: 15px; ${DUAS_LINHAS}; ${tit}">${esc(d.titulo)}</span>
      <div style="display: flex; gap: 8px; font-size: 12px; color: #5B6577">
        <span style="flex-grow: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">${proximo ? `Próximo: ${esc(proximo.titulo)}` : ''}</span>
        <span style="flex-shrink: 0; font-weight: 600">${n}/${d.passos.length}</span>
      </div>
    </div>
    ${avatarNoItem && d.casal_id ? bolinhas(20, 9) : ''}
  </div>`;
}

function itemDemanda(d, avatarNoItem) {
  if (d.passos?.length) return itemComPassos(d, avatarNoItem);
  const f = d.feita;
  const chk = 'flex-shrink: 0; width: 24px; height: 24px; border-radius: 99px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; ' +
    (f ? 'background: #15803D; border: 2px solid #15803D' : 'background: #FFFFFF; border: 2px solid #AEB8C6');
  const tit = `flex-grow: 1; min-width: 0; font-size: 15px; ${DUAS_LINHAS}; ` +
    (f ? 'color: #8792A2; text-decoration: line-through' : 'color: #0F172A');
  return `<div style="display: flex; align-items: center; gap: 12px">
    <span class="toque" role="checkbox" tabindex="0" aria-checked="${f}" aria-label="Marcar ${esc(d.titulo)}" data-acao="marcar" data-v="${d.id}" style="${chk}">${f ? I.check : ''}</span>
    <span role="button" tabindex="0" data-acao="ver-demanda" data-v="${d.id}" style="${tit}">${esc(d.titulo)}</span>
    ${avatarNoItem && d.casal_id ? bolinhas(20, 9) : ''}
  </div>`;
}

function demandas() {
  const lista = S.dados.demandas;
  const dia = hoje();
  const semana = lista ? R.placarSemana(lista, dia) : null;
  const topo = cabecalho(R.dataExtensoCurta(dia), 'Demandas',
    `<div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px">
      <span style="font-size: 20px; font-weight: 700">${semana ? semana.x : '–'}<span style="font-size: 14px; font-weight: 500; color: #DCE7FA"> / ${semana ? semana.y : '–'}</span></span>
      <span style="font-size: 12px; color: #DCE7FA">feitas na semana</span>
    </div>`);

  const abas = segmentos(
    [['hoje', 'Hoje'], ['semana', 'Semana'], ['depois', 'Depois']].map(([v, n]) =>
      [v, lista ? `${n} · ${R.pendentesNaAba(lista, v)}` : n]),
    S.aba, 'aba', 40, 14);

  let corpo = '';
  if (lista) {
    corpo = R.grupos(lista, S.aba, dia, S.areas).map((g) => `<div style="${CARTAO} padding: 12px 14px; display: flex; flex-direction: column; gap: 10px">
      <div style="display: flex; align-items: center; gap: 10px">
        ${selo(g)}
        <span style="flex-grow: 1; font-size: 14px; font-weight: 600">${esc(g.nome)}</span>
        ${g.junto
          ? `<span style="display: flex; align-items: center; gap: 6px; font-size: 12px; color: #5B6577">${bolinhas()}juntos</span>`
          : `<span style="font-size: 12px; color: #5B6577">${g.pendentes === 0 ? '✔' : `${g.pendentes} pendente${g.pendentes > 1 ? 's' : ''}`}</span>`}
      </div>
      ${g.itens.map((d) => itemDemanda(d, !g.junto)).join('')}
    </div>`).join('') || vazio('Nada por aqui.');
  }
  return { topo, conteudo: `${abas}<div class="corpo">${corpo}</div>` };
}

/* ---------- Metas ---------- */
function filtrosMetas() {
  const lista = [['todas', 'Todas'], ...S.categorias.filter((c) => c.dono_id === S.eu && c.ativa).map((c) => [c.chave, c.nome])];
  if (lista.length <= 4) return segmentos(lista, S.filtro, 'filtro', 38, 13);
  return `<div class="rolagem">${lista.map(([v, nome]) =>
    `<button type="button" class="chip" data-acao="filtro" data-v="${esc(v)}" aria-pressed="${v === S.filtro}">${esc(nome)}</button>`).join('')}</div>`;
}

function metas() {
  const d = S.dados.metas;
  const dia = hoje();
  const topo = cabecalho(d ? R.horizonte(d.metas) : 'Seus objetivos', 'Metas',
    `<button type="button" data-acao="nova-meta" aria-label="Nova meta" style="width: 44px; height: 44px; border-radius: 12px; border: 0; background: rgba(255,255,255,0.16); color: #FFFFFF; display: flex; align-items: center; justify-content: center">${I.mais}</button>`);

  let corpo = '';
  if (d) {
    corpo = d.metas
      .filter((m) => S.filtro === 'todas' || m.categoria === S.filtro)
      .map((m) => {
        const v = R.visualMeta(m, S.areas, S.categorias);
        const ligadas = d.ligadas.filter((x) => x.meta_id === m.id);
        const pct = R.progressoMeta(m, ligadas, d.treinosSemana);
        return `<div role="button" tabindex="0" data-acao="ver-meta" data-v="${m.id}" style="${CARTAO} padding: 12px 14px; display: flex; flex-direction: column; gap: 10px">
          <div style="display: flex; align-items: center; gap: 10px">
            ${selo(v, 34)}
            <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
              <span style="font-size: 15px; font-weight: 600; ${DUAS_LINHAS}">${esc(m.titulo)}</span>
              <span style="font-size: 12px; color: #5B6577">${esc(R.textoPrazo(m, d.treinosSemana, dia))}</span>
            </div>
            <span style="font-size: 15px; font-weight: 700; color: ${esc(v.fg)}">${pct}%</span>
          </div>
          <div style="height: 6px; border-radius: 99px; background: #E8ECF2; overflow: hidden"><div class="barra" style="height: 6px; border-radius: 99px; width: ${pct}%; background: ${esc(v.fg)}"></div></div>
          <span style="font-size: 12px; color: #5B6577">${R.textoEmpurram(m, ligadas)}</span>
        </div>`;
      }).join('') || vazio(d.metas.length ? 'Nenhuma meta neste filtro.' : 'Nenhuma meta ainda. Toque no + para criar.');
  }
  return { topo, conteudo: `${d ? filtrosMetas() : ''}<div class="corpo">${corpo}</div>` };
}

/* ---------- Saúde ---------- */
function seletor() {
  const pilula = (v, nome) => {
    const s = S.sub === v;
    const travado = v === 'casal' && !S.casalId;
    return `<button type="button" class="pilula" data-acao="sub" data-v="${v}"${travado ? ' disabled' : ''} aria-pressed="${s}" style="${F} height: 30px; padding: 0 14px; border-radius: 99px; ${s ? 'background: #FFFFFF; color: #1F5FBF' : 'color: #FFFFFF'}; font-size: 13px; font-weight: ${s ? 600 : 500}; display: flex; align-items: center${travado ? '; opacity: .45' : ''}">${nome}</button>`;
  };
  return `<div style="display: flex; background: rgba(255,255,255,0.16); border-radius: 99px; padding: 3px">${pilula('eu', 'Eu')}${pilula('casal', 'Casal')}</div>`;
}

const link = (acao, texto) =>
  `<button type="button" class="toque" data-acao="${acao}" style="border: 0; background: transparent; padding: 0; ${F} font-size: 12px; font-weight: 600; color: #1F5FBF">${texto}</button>`;

function saudeEu() {
  const d = S.dados.saude;
  const dia = hoje();
  const engrenagem = `<div style="display: flex; align-items: center; gap: 8px">
    ${seletor()}
    <button type="button" data-acao="habitos" aria-label="Meus hábitos" style="width: 36px; height: 36px; border-radius: 10px; border: 0; background: rgba(255,255,255,0.16); color: #FFFFFF; display: flex; align-items: center; justify-content: center">${I.engrenagem}</button>
  </div>`;
  const topo = cabecalho(R.dataExtensoCurta(dia), S.periodo === 'dia' ? 'Meu dia' : 'Histórico', engrenagem, 18);
  if (S.periodo !== 'dia') return { topo, conteudo: historico(historicoEu) };
  if (!d) return { topo, conteudo: `${seletorPeriodo()}<div class="corpo"></div>` };

  const meta = d.meta;
  const n = d.nutricao || {};
  let anelHtml;
  if (!meta || !meta.kcal) {
    anelHtml = `<div role="button" tabindex="0" data-acao="metas-saude" style="${CARTAO} padding: 22px 16px; display: flex; flex-direction: column; align-items: center; gap: 4px">
      <span style="font-size: 16px; font-weight: 600; color: #1F5FBF">Defina suas metas</span>
      <span style="font-size: 12px; color: #5B6577">Calorias, macros, água, treino e passos</span>
    </div>
    <div style="text-align: center">${link('refeicao', 'Registrar refeição')}</div>`;
  } else {
    const a = R.anel(Number(n.kcal || 0), meta.kcal);
    const macro = (nome, v, alvo, cor) => `<div style="display: flex; flex-direction: column; gap: 5px">
      <div style="display: flex; justify-content: space-between; font-size: 13px"><span style="color: #5B6577">${nome}</span><span style="font-weight: 600">${R.num(v)}/${alvo ? R.num(alvo) : '—'} g</span></div>
      <div style="height: 5px; border-radius: 99px; background: #E8ECF2; overflow: hidden"><div class="barra" style="height: 5px; border-radius: 99px; width: ${R.pctBarra(Number(v || 0), alvo)}%; background: ${cor}"></div></div>
    </div>`;
    anelHtml = `<div role="button" tabindex="0" aria-label="Registrar refeição" data-acao="refeicao" style="${CARTAO} padding: 16px; display: flex; align-items: center; gap: 18px">
      <div style="position: relative; width: 132px; height: 132px; flex-shrink: 0">
        <svg width="132" height="132" viewBox="0 0 132 132" aria-hidden="true">
          <circle cx="66" cy="66" r="56" fill="none" stroke="#E8ECF2" stroke-width="12"></circle>
          <circle class="anel" cx="66" cy="66" r="56" fill="none" stroke="${a.cor}" stroke-width="12" stroke-linecap="round" stroke-dasharray="351.9" stroke-dashoffset="${a.offset}" transform="rotate(-90 66 66)"></circle>
        </svg>
        <div style="position: absolute; left: 0; top: 0; width: 132px; height: 132px; display: flex; flex-direction: column; align-items: center; justify-content: center">
          <span style="font-size: 28px; font-weight: 700; letter-spacing: -0.5px">${n.tem_estimativa ? '≈' : ''}${R.num(a.numero)}</span>
          <span style="font-size: 12px; color: #5B6577">${a.rotulo}</span>
        </div>
      </div>
      <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 12px">
        ${macro('Proteína', n.proteina_g, meta.proteina_g, '#15803D')}
        ${macro('Carbo', n.carbo_g, meta.carbo_g, '#C2410C')}
        ${macro('Gordura', n.gordura_g, meta.gordura_g, '#6D28D9')}
      </div>
    </div>`;
  }

  const icone = (fundo, cor, desenho) =>
    `<span style="width: 40px; height: 40px; border-radius: 10px; background: ${fundo}; color: ${cor}; display: flex; align-items: center; justify-content: center">${desenho}</span>`;

  const agua = `<div style="${CARTAO} padding: 12px 16px; display: flex; align-items: center; gap: 12px">
    ${icone('#E6EEFD', '#1D4ED8', I.gota)}
    <div style="flex-grow: 1; display: flex; flex-direction: column; gap: 2px">
      <span style="font-size: 12px; color: #5B6577">Água</span>
      <span style="font-size: 16px; font-weight: 600">${meta?.agua_ml
        ? `${R.litros(d.aguaMl)} <span style="font-weight: 400; color: #5B6577; font-size: 14px">/ ${R.litros(meta.agua_ml)} L</span>`
        : `${R.litros(d.aguaMl)} <span style="font-weight: 400; color: #5B6577; font-size: 14px">L</span>`}</span>
    </div>
    <button type="button" data-acao="agua" style="height: 40px; padding: 0 14px; border-radius: 10px; border: 0; background: #1F5FBF; color: #FFFFFF; ${F} font-size: 14px; font-weight: 600">+ 250 ml</button>
  </div>`;

  const t = d.treino;
  let textoTreino = 'Nenhum treino hoje';
  if (t) textoTreino = [t.descricao || t.modalidade, t.duracao_min ? `${t.duracao_min} min` : ''].filter(Boolean).join(' · ');
  else if (d.planoHoje) textoTreino = d.planoHoje.descanso ? 'Descanso' : `Hoje: ${d.planoHoje.titulo}`;
  const treino = `<div role="button" tabindex="0" data-acao="treino" style="${CARTAO} padding: 12px 16px; display: flex; align-items: center; gap: 12px">
    ${icone('#E5F5EA', '#15803D', I.halter)}
    <div style="flex-grow: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px">
      <span style="font-size: 12px; color: #5B6577">Treino</span>
      <span style="font-size: 16px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis${t ? '' : '; color: #8792A2'}">${esc(textoTreino)}</span>
    </div>
    ${t ? '<span style="font-size: 18px; color: #15803D">✔</span>' : ''}
  </div>`;

  const p = R.resumoPeso(d.pesos);
  let diff = '';
  if (p && p.diff != null) {
    const bom = p.diff < 0 && meta?.objetivo === 'perda';
    const sinal = p.diff < 0 ? '−' : p.diff > 0 ? '+' : '';
    diff = ` <span style="font-size: 12px; font-weight: 600; color: ${bom ? '#15803D' : '#5B6577'}">${sinal}${R.num(Math.abs(p.diff), 1)}</span>`;
  }
  const pequeno = (tipo, nome, valor, linha = '') => `<div role="button" tabindex="0" data-acao="registrar" data-v="${tipo}" style="${CARTAO} padding: 12px 14px; display: flex; flex-direction: column; gap: 2px">
    <span style="font-size: 12px; color: #5B6577">${nome}</span>
    <span style="font-size: 18px; font-weight: 700">${valor}</span>${linha}
  </div>`;
  const c = d.vcorpo;
  const linhaTmb = c?.tmb_kcal
    ? `<span style="font-size: 10px; color: #5B6577">TMB ${R.num(c.tmb_kcal)} kcal · gasto ${R.num(c.gasto_kcal)}</span>`
    : '';
  const nova = R.revisaoSugerida(meta, c?.kcal_sugerida);
  const aviso = nova
    ? `<div style="font-size: 12px; color: #5B6577; text-align: center">Meta sugerida mudou: ${R.num(nova)} kcal · ${link('metas-saude', 'Revisar')}</div>`
    : '';

  return {
    topo,
    conteudo: `${seletorPeriodo()}<div class="corpo">${anelHtml}${agua}${treino}
      <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">
        ${pequeno('passos', 'Passos', d.passos != null ? R.num(d.passos) : '—')}
        ${pequeno('peso', 'Peso', p ? `${R.num(p.kg, 1, 2)} kg${diff}` : '—', linhaTmb)}
      </div>
      ${cartaoBalancoDia(d)}
      ${aviso}
      ${faixaHabitos(d.habitos, d.registros, dia)}
      <button type="button" data-acao="fechar-dia" style="margin-top: auto; height: 50px; border-radius: 14px; border: 1.5px solid #1F5FBF; background: #FFFFFF; color: #1F5FBF; ${F} font-size: 15px; font-weight: 600">Fechar meu dia</button>
    </div>`,
  };
}

/* ---------- Casal ---------- */
const bolinhaOk = (ok) =>
  'width: 24px; height: 24px; border-radius: 99px; display: flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 700; ' +
  (ok ? 'background: #E5F5EA; color: #15803D' : 'background: #F1F3F6; color: #8792A2');
const FUNDO_VENCEDOR = { '#1F5FBF': '#F2F6FD', '#BE185D': '#FDF2F7' };

function saudeCasal() {
  const d = S.dados.casal;
  const dia = hoje();
  const direita = `<div style="display: flex; align-items: center; gap: 8px">
    ${seletor()}
    <button type="button" data-acao="compartilhar" aria-label="O que eu compartilho" style="width: 36px; height: 36px; border-radius: 10px; border: 0; background: rgba(255,255,255,0.16); color: #FFFFFF; display: flex; align-items: center; justify-content: center">${I.engrenagem}</button>
  </div>`;
  const topo = cabecalho(`Hoje, ${R.dataCurta(dia)}`, 'Casal', direita, 18);
  if (S.periodo !== 'dia') return { topo, conteudo: historico(historicoCasal) };
  if (!d) return { topo, conteudo: `${seletorPeriodo()}<div class="corpo"></div>` };

  const [a, b] = dupla();
  const pessoas = [a, b].map((p) => {
    const chaves = d.chaves.find((c) => c.user_id === p.id) || {};
    const minha = p.id === S.eu;
    const placar = minha || !!chaves.placar;
    return {
      ...p,
      placar,
      mostrar: minha ? { alimentacao: true, agua: true, treinos: true } : chaves,
      hoje: placar ? d.fechamentos.find((f) => f.user_id === p.id && f.data === dia) || null : null,
    };
  });
  const quem = R.vencedor(pessoas[0].hoje, pessoas[1].hoje);

  const caixa = (p, lado) => {
    const venceu = quem === lado;
    const empate = quem === 'empate';
    let borda = 'border: 1px solid #E3E8F0';
    if (venceu) borda = `border: 2px solid ${p.cor}; background: ${FUNDO_VENCEDOR[p.cor] || '#F2F6FD'}`;
    if (empate) borda = 'border: 2px solid #1F5FBF; background: #F2F6FD';
    let texto = 'metas batidas';
    if (!p.placar) texto = 'não compartilhado';
    else if (!p.hoje) texto = 'ainda não fechou';
    else if (venceu) texto = '✔ venceu hoje';
    else if (empate) texto = 'empate';
    return `<div style="${borda}; border-radius: 12px; padding: 10px 12px; display: flex; align-items: center; gap: 10px">
      <span style="width: 34px; height: 34px; flex-shrink: 0; border-radius: 99px; background: ${esc(p.cor)}; color: #FFFFFF; font-size: 13px; font-weight: 700; display: flex; align-items: center; justify-content: center">${esc(p.inicial)}</span>
      <div style="display: flex; flex-direction: column">
        <span style="font-size: 22px; font-weight: 700${venceu ? `; color: ${p.cor}` : ''}">${p.hoje ? `${p.hoje.metas_batidas}/${p.hoje.metas_total}` : '–'}</span>
        <span style="font-size: 11px; ${venceu ? `font-weight: 600; color: ${p.cor}` : 'color: #5B6577'}">${texto}</span>
      </div>
    </div>`;
  };

  const celula = (p, chave) => {
    const det = p.hoje?.detalhe?.[chave];
    const ok = !!det?.ok;
    const valor = p.hoje ? R.valorCelula(chave, p.hoje.detalhe, p.mostrar) : '';
    return `<div style="display: flex; flex-direction: column; align-items: center; gap: 1px">
      <span style="${bolinhaOk(ok)}">${ok ? '✔' : '–'}</span>
      <span style="font-size: ${valor === 'não compartilhado' ? 9.5 : 11}px; line-height: 1.15; text-align: center; color: #5B6577">${valor}</span>
    </div>`;
  };
  // só com o placar ligado; sem o hábito visível (ou sem o hábito), não há o que afirmar
  const sono = (p) => {
    const h = p.placar ? (d.habitos || []).find((x) => x.user_id === p.id && R.ehSono(x.nome)) : null;
    const ok = !!h && d.noites.some((n) => n.habito_id === h.id);
    const texto = !p.placar || (!h && p.id !== S.eu) ? 'não compartilhado' : '';
    return `<div data-sono style="display: flex; flex-direction: column; align-items: center; gap: 1px">
      <span style="${bolinhaOk(ok)}">${ok ? '✔' : '–'}</span>
      <span style="font-size: 9.5px; line-height: 1.15; text-align: center; color: #5B6577">${texto}</span>
    </div>`;
  };
  const linhas = [
    ['calorias', 'Calorias', 'dentro da meta'],
    ['proteina', 'Proteína', 'bateu o mínimo'],
    ['macros', 'Macros', 'carbo e gordura'],
    ['agua', 'Água', 'meta do dia'],
    ['treino', 'Treino', 'planejado hoje'],
  ];

  const [idA, idB] = [pessoas[0], pessoas[1]];
  const visiveis = d.fechamentos.filter((f) => pessoas.some((p) => p.id === f.user_id && p.placar));
  const sem = R.diasVencidos(visiveis, idA.id, idB.id, dia);
  const faixa = (n, cor) => `<div class="barra" style="height: 10px; width: ${Math.round((n / sem.dias) * 100)}%; background: ${cor}"></div>`;
  const legenda = (p, n) => `<span style="display: flex; align-items: center; gap: 6px"><span style="width: 10px; height: 10px; border-radius: 99px; background: ${esc(p.cor)}"></span>${esc(p.nome)} · ${n}</span>`;

  return {
    topo,
    conteudo: `${seletorPeriodo()}<div class="corpo">
      <div style="${CARTAO} padding: 14px 16px; display: flex; flex-direction: column; gap: 12px">
        <span style="font-size: 14px; font-weight: 600">Quem fechou melhor o dia</span>
        <div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px">${caixa(pessoas[0], 'a')}${caixa(pessoas[1], 'b')}</div>
      </div>
      <div style="${CARTAO} padding: 6px 16px">
        <div style="display: grid; grid-template-columns: 1fr 70px 70px; align-items: center; height: 34px; font-size: 12px; font-weight: 600; color: #5B6577">
          <span>Meta do dia</span>${pessoas.map((p) => `<span style="text-align: center; color: ${esc(p.cor)}">${esc(p.nome)}</span>`).join('')}
        </div>
        ${linhas.map(([chave, nome, sub]) => `<div style="display: grid; grid-template-columns: 1fr 70px 70px; align-items: center; min-height: 44px; border-top: 1px solid #EDF0F4">
          <div style="display: flex; flex-direction: column; gap: 1px">
            <span style="font-size: 14px; font-weight: 500">${nome}</span>
            <span style="font-size: 11px; color: #5B6577">${sub}</span>
          </div>
          ${celula(pessoas[0], chave)}${celula(pessoas[1], chave)}
        </div>`).join('')}
        <div style="display: grid; grid-template-columns: 1fr 70px 70px; align-items: center; min-height: 44px; border-top: 1px solid #EDF0F4">
          <div style="display: flex; flex-direction: column; gap: 1px">
            <span style="font-size: 14px; font-weight: 500">Dormiu até 23h</span>
            <span style="font-size: 11px; color: #5B6577">ontem à noite</span>
          </div>
          ${sono(pessoas[0])}${sono(pessoas[1])}
        </div>
      </div>
      ${d.balanco ? balancoCasalDia(d.balanco, d.chaves, dia) : ''}
      <div style="${CARTAO} padding: 12px 16px; display: flex; flex-direction: column; gap: 10px">
        <div style="display: flex; align-items: baseline; justify-content: space-between">
          <span style="font-size: 14px; font-weight: 600">Dias vencidos na semana</span>
          <span style="font-size: 12px; color: #5B6577">${sem.contados} de ${sem.dias} dia${sem.dias > 1 ? 's' : ''}</span>
        </div>
        <div style="height: 10px; border-radius: 99px; background: #E8ECF2; overflow: hidden; display: flex">${faixa(sem.a, idA.cor)}${faixa(sem.b, idB.cor)}</div>
        <div style="display: flex; gap: 16px; font-size: 13px; color: #334155">${legenda(idA, sem.a)}${legenda(idB, sem.b)}</div>
      </div>
    </div>`,
  };
}

/** Semana e Mês: o período vem do que foi escolhido, os números do que já chegou. */
function historico(desenho) {
  const d = S.dados[chaveDaTela()];
  const p = d?.p || R.periodo(S.periodo, S.recuo, hoje());
  return `${seletorPeriodo()}<div class="corpo">${navegacao(p, S.recuo)}${d ? desenho(d) : ''}</div>`;
}

export const chaveDaTela = () => {
  if (S.tela !== 'saude') return S.tela;
  if (S.periodo !== 'dia') return `hist:${S.sub}:${S.periodo}:${S.recuo}`;
  return S.sub === 'casal' ? 'casal' : 'saude';
};
export const montar = () => ({ demandas, metas, saude: S.sub === 'casal' ? saudeCasal : saudeEu })[S.tela]();
