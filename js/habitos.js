// Hábitos do dia: a faixa na Saúde e a folha "Meus hábitos".
import * as R from './regras.js';
import { S, sb, esc, hoje, ok, salvar, avisar, semRede, falhaDeRede } from './base.js';
import { abrir, campo, numero, interruptor, ligado, texto, erro, botaoSalvar, lerNumero } from './folha.js';

/** Faixa compacta: um chip por hábito ativo, uma linha só. */
export function faixaHabitos(habitos, registros, dia) {
  const ativos = (habitos || []).filter((h) => h.ativo);
  if (!ativos.length) return '';
  return `<div class="habitos">
    <span class="habitos-titulo">Hábitos</span>
    <div class="habitos-linha">${ativos.map((h) => {
      const sono = R.ehSono(h.nome);
      const data = R.dataDoHabito(h, dia);
      const feito = registros.some((r) => r.habito_id === h.id && r.data === data);
      return `<div class="habito">
        <button type="button" class="habito-chip" data-acao="habito" data-v="${h.id}" aria-pressed="${feito}">
          <span class="marca${feito ? ' feita' : ''}">${feito ? '✔' : ''}</span>
          <span>${esc(h.nome)}${sono ? ' <small>ontem à noite</small>' : ''}</span>
        </button>
        <span class="habito-conta">${R.feitosNaSemana(registros, h.id, dia)}/${h.vezes_semana} na semana</span>
      </div>`;
    }).join('')}</div>
  </div>`;
}

/** Marca ou desmarca o dia (para "Na cama até 23h", a noite de ontem). */
const gravando = new Set();
export async function marcarHabito(id, { desenhar, recarregar }) {
  const d = S.dados.saude;
  const h = d?.habitos.find((x) => x.id === id);
  if (!h || gravando.has(id)) return;
  gravando.add(id);
  const data = R.dataDoHabito(h, hoje());
  const antes = d.registros;
  const marcado = antes.some((r) => r.habito_id === id && r.data === data);
  d.registros = marcado ? antes.filter((r) => !(r.habito_id === id && r.data === data)) : [...antes, { habito_id: id, data }];
  desenhar();
  const feito = await salvar(() => (marcado
    ? sb.from('habito_registros').delete().eq('habito_id', id).eq('data', data)
    : sb.from('habito_registros').insert({ habito_id: id, user_id: S.eu, data })));
  gravando.delete(id);
  if (!feito) {
    d.registros = antes;
    desenhar();
    return;
  }
  recarregar();
}

export async function meusHabitos() {
  let lista;
  try {
    lista = await sb.from('habitos').select('id,nome,vezes_semana,ativo').eq('user_id', S.eu).order('criado_em').order('nome').then(ok);
  } catch (e) {
    if (falhaDeRede(e)) semRede(true);
    avisar('Não deu para abrir. Tente de novo.');
    return;
  }
  const linha = (h, i) => `<div class="cartao">
    <div class="habito-campos">${campo('Nome', `nome${i}`, h.nome, 'type="text" maxlength="60"')}${numero('Vezes por semana', `vezes${i}`, h.vezes_semana)}</div>
    ${interruptor('Ativo', `ativo${i}`, h.ativo)}
  </div>`;

  const form = abrir('Meus hábitos', `
    ${lista.map(linha).join('') || '<div class="vazio">Nenhum hábito ainda.</div>'}
    <div class="cartao">
      <span style="font-size: 14px; font-weight: 600">Novo hábito</span>
      <div class="habito-campos">${campo('Nome', 'novo_nome', '', 'type="text" maxlength="60"')}${numero('Vezes por semana', 'novo_vezes', 7)}</div>
    </div>
    ${botaoSalvar()}
  `, async (f) => {
    const vezesOk = (v) => Number.isInteger(v) && v >= 1 && v <= 7;
    const mudancas = [];
    for (const [i, h] of lista.entries()) {
      const novo = { nome: texto(f, `nome${i}`), vezes_semana: lerNumero(texto(f, `vezes${i}`)), ativo: ligado(f, `ativo${i}`) };
      if (!novo.nome) { erro(f, 'Todo hábito precisa de um nome.'); return false; }
      if (!vezesOk(novo.vezes_semana)) { erro(f, 'Vezes por semana vai de 1 a 7.'); return false; }
      if (novo.nome !== h.nome || novo.vezes_semana !== h.vezes_semana || novo.ativo !== h.ativo) mudancas.push([h.id, novo]);
    }
    const nome = texto(f, 'novo_nome');
    const vezes = lerNumero(texto(f, 'novo_vezes'));
    if (nome && !vezesOk(vezes)) { erro(f, 'Vezes por semana vai de 1 a 7.'); return false; }
    for (const [id, dados] of mudancas) {
      if (!(await salvar(() => sb.from('habitos').update(dados).eq('id', id)))) return false;
    }
    if (nome && !(await salvar(() => sb.from('habitos').insert({ user_id: S.eu, nome, vezes_semana: vezes })))) return false;
    return true;
  });
  return form;
}
