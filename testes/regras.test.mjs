// Contas conferidas à mão. Uso: node --test testes/
import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/regras.js';

test('data no fuso de São Paulo não vira o dia depois das 21h', () => {
  assert.equal(R.dataSP('2026-11-30T00:30:00Z'), '2026-11-29'); // 21h30 em SP
  assert.equal(R.dataSP('2026-11-30T03:00:00Z'), '2026-11-30');
});

test('semana é de segunda a domingo', () => {
  assert.equal(R.segundaDe('2026-11-29'), '2026-11-23'); // domingo
  assert.equal(R.segundaDe('2026-11-23'), '2026-11-23');
  assert.equal(R.segundaDe('2026-11-30'), '2026-11-30');
  assert.equal(R.dataExtensoCurta('2026-11-29'), 'Domingo, 29 nov');
});

const D = (quando, feita_em = null, extra = {}) => ({ quando, feita: !!feita_em, feita_em, area: 'sistema', ...extra });

test('X / Y da semana', () => {
  const lista = [
    D('hoje'), D('semana'), D('depois'),
    D('hoje', '2026-11-24T12:00:00Z'),
    D('depois', '2026-11-29T12:00:00Z'),
    D('semana', '2026-11-23T02:00:00Z'), // domingo 22 às 23h em SP: semana passada
  ];
  assert.deepEqual(R.placarSemana(lista, '2026-11-29'), { x: 2, y: 4 });
  assert.equal(R.visivel(lista[5], '2026-11-29'), false);
  assert.equal(R.visivel(lista[3], '2026-11-30'), false); // some na segunda seguinte
});

const AREAS = [
  { dono_id: 'eu', chave: 'lojas', nome: 'Lojas', sigla: 'LJ', cor: '#1D4ED8', fundo: '#E6EEFD', ordem: 20 },
  { dono_id: 'eu', chave: 'sistema', nome: 'Sistema', sigla: 'SI', cor: '#6D28D9', fundo: '#F0E9FD', ordem: 10 },
  { dono_id: 'ela', chave: 'sistema', nome: 'Dela', sigla: 'DL', cor: '#000000', fundo: '#FFFFFF', ordem: 1 },
  { dono_id: 'ela', chave: 'atelie', nome: 'Ateliê', sigla: 'AT', cor: '#BE185D', fundo: '#FCE8F1', ordem: 5 },
];

test('blocos seguem a tabela de áreas; compartilhada fica na sua área; feita no fim', () => {
  const areas = R.juntarPorChave(AREAS, 'eu');
  assert.deepEqual(areas.map((a) => a.nome), ['Sistema', 'Lojas', 'Ateliê']);
  const g = R.grupos([
    D('hoje', null, { area: 'nova_area' }),
    D('hoje', '2026-11-29T10:00:00Z', { area: 'sistema', id: 'feita' }),
    D('hoje', null, { area: 'sistema', id: 'aberta' }),
    D('hoje', null, { area: 'lojas', casal_id: 'c' }),
  ], 'hoje', '2026-11-29', areas);
  assert.deepEqual(g.map((x) => x.area), ['sistema', 'lojas', 'nova_area']);
  assert.deepEqual(g[0].itens.map((x) => x.id), ['aberta', 'feita']);
  assert.deepEqual([g[0].junto, g[1].junto, g[1].sigla, g[2].nome, g[0].pendentes], [false, true, 'LJ', 'Nova area', 1]);
});

test('chave gerada do nome', () => {
  assert.equal(R.chaveDe('  Finanças da Família! '), 'financas_da_familia');
  assert.equal(R.chaveDe('TESTE cat'), 'teste_cat');
});

test('refeição: tipo pelo horário, rótulo para 100 g, quantidade', () => {
  assert.deepEqual([9, 10, 14, 15, 18, 19, 23, 0].map(R.tipoRefeicao), ['cafe', 'almoco', 'almoco', 'lanche', 'lanche', 'jantar', 'jantar', 'cafe']);
  assert.equal(R.horaSP('2026-11-30T00:30:00Z'), 21);
  assert.equal(R.por100(120, 30), 400);
  assert.deepEqual(R.nutrientes({ kcal_100g: 400, proteina_100g: 80, carbo_100g: 10, gordura_100g: 5 }, 45),
    { kcal: 180, proteina_g: 36, carbo_g: 4.5, gordura_g: 2.3, fibra_g: null });
  assert.equal(R.doOpenFoodFacts('1', { product: { product_name: 'X', nutriments: {} } }), null);
  const a = R.doOpenFoodFacts('123456', { product: { product_name: 'Refri', brands: 'Marca, Outra', serving_quantity: '350', nutriments: { 'energy-kcal_100g': 44, carbohydrates_100g: 10.57 } } });
  assert.deepEqual([a.marca, a.porcao_g, a.kcal_100g, a.carbo_100g, a.proteina_100g, a.conferido], ['Marca', 350, 44, 10.6, null, false]);
});

test('hábitos: sono vale para ontem; conta só a semana', () => {
  assert.equal(R.dataDoHabito({ nome: 'Na cama até 23h' }, '2026-11-23'), '2026-11-22');
  assert.equal(R.dataDoHabito({ nome: 'Leitura da Bíblia' }, '2026-11-23'), '2026-11-23');
  const reg = ['2026-11-22', '2026-11-23', '2026-11-25'].map((data) => ({ habito_id: 'h', data }));
  assert.equal(R.feitosNaSemana(reg, 'h', '2026-11-29'), 2);
});

test('histórico: períodos, fatias, médias, peso e placar', () => {
  const s = R.periodo('semana', 0, '2026-11-30');
  assert.deepEqual([s.de, s.ate, s.dias.length], ['2026-11-30', '2026-12-06', 7]);
  assert.equal(R.periodo('semana', 1, '2026-11-30').de, '2026-11-23');
  const m = R.periodo('mes', 0, '2026-11-30');
  assert.deepEqual([m.de, m.ate, m.nome], ['2026-11-01', '2026-11-30', 'Novembro 2026']);
  assert.equal(R.periodo('mes', 11, '2026-11-30').de, '2025-12-01');
  assert.equal(R.periodo('mes', 0, '2028-02-10').ate, '2028-02-29');
  assert.deepEqual(R.fatias('mes', m.dias).map((f) => f.nome), ['1', '2–8', '9–15', '16–22', '23–29', '30']);
  assert.equal(R.media([null, undefined, 10, 20]), 15);
  assert.equal(R.media([]), null);
  assert.deepEqual(R.pesosPorDia([{ data: '2026-11-02', kg: '81', criado_em: '2' }, { data: '2026-11-02', kg: '80', criado_em: '3' }, { data: '2026-11-01', kg: 82, criado_em: '1' }]),
    [{ data: '2026-11-01', kg: 82 }, { data: '2026-11-02', kg: 80 }]);
  const f = (user_id, data, b, t, detalhe = {}) => ({ user_id, data, metas_batidas: b, metas_total: t, detalhe });
  const p = R.placarPeriodo([f('a', '2026-11-30', 4, 5, { agua: { ok: true }, treino: { ok: false, descanso: true } }), f('b', '2026-11-30', 2, 5), f('a', '2026-12-01', 1, 4)], 'a', 'b', s.dias);
  assert.deepEqual([p.a.batidas, p.a.total, p.a.venceu, p.b.venceu], [5, 9, 1, 0]);
  assert.deepEqual(p.a.porMeta, { agua: { ok: 1, total: 1 } });
});

test('balanço: gasto menos comido, cor e totais', () => {
  const b = (medido, estimado, comido, meta) => R.balancoDia({ medido, estimado, comido, meta });
  assert.deepEqual(b(2400, 2000, 2200, 2300), { gasto: 2400, medido: true, comido: 2200, saldo: 200, acimaDaMeta: false, cor: 'dentro' });
  assert.deepEqual([b(null, 2000, 2200, 2300).saldo, b(null, 2000, 2200, 2300).cor, b(null, 2000, 2200, 2300).medido], [-200, 'fora', false]);
  assert.equal(b(3000, null, 2500, 2000).cor, 'fora');          // déficit, mas acima da meta
  assert.equal(b(2000, null, 2000, 0).cor, 'dentro');
  assert.deepEqual([b(2400, 2000, null, 2000).cor, b(2400, 2000, null, 2000).saldo], ['sem', null]);
  assert.deepEqual([b(0, null, 1500, null).gasto, b(0, null, 1500, null).cor], [null, 'sem']);
  assert.equal(b(null, null, 1500, 2000).cor, 'dentro');
  const r = R.resumoBalanco([b(2500, null, 2000), b(2000, null, 2300), b(2500, null, null)]);
  assert.deepEqual(r, { comRegistro: 2, dentro: 1, total: 200, media: 100, mediaComido: 2150 });
  assert.deepEqual(R.resumoBalanco([]), { comRegistro: 0, dentro: 0, total: null, media: null, mediaComido: null });
});

test('dia da semana do plano: segunda = 1, domingo = 7', () => {
  assert.equal(R.diaSemana('2026-11-23'), 1);
  assert.equal(R.diaSemana('2026-11-29'), 7);
});

test('% das metas', () => {
  assert.equal(R.progressoMeta({ fonte_auto: 'treinos_semana', alvo: 5 }, [], 4), 80);
  assert.equal(R.progressoMeta({ alvo: 5, atual: 1 }, [], 0), 20);
  assert.equal(R.progressoMeta({ alvo: 5, atual: 9 }, [], 0), 100);
  assert.equal(R.progressoMeta({}, [{ feita: true }, { feita: false }, { feita: false }], 0), 33);
  assert.equal(R.progressoMeta({}, [], 0), 0);
});

test('textos das metas como no protótipo', () => {
  assert.equal(R.textoPrazo({ prazo: '2027-03-31', alvo: 5, atual: 1 }, 0, '2026-11-29'), 'até mar/2027 · 1 de 5');
  assert.equal(R.textoPrazo({ prazo: '2027-01-31', alvo: 100, atual: 60, unidade: '%' }, 0, '2026-11-29'), 'até jan/2027');
  assert.equal(R.textoPrazo({ prazo: '2026-12-20' }, 0, '2026-11-29'), 'até 20/dez');
  assert.equal(R.textoPrazo({ fonte_auto: 'treinos_semana', alvo: 5 }, 4, '2026-11-29'), 'esta semana · 4 de 5');
  assert.equal(R.textoEmpurram({}, [{ quando: 'hoje' }, { quando: 'semana' }, { quando: 'depois' }]), '2 demandas desta semana empurram esta meta');
  assert.equal(R.textoEmpurram({}, [{ quando: 'hoje' }]), '1 demanda desta semana empurra esta meta');
  assert.equal(R.horizonte([{ prazo: '2027-01-31' }, { prazo: '2027-03-31' }]), 'Até março de 2027');
});

test('anel: kcal restantes e acima', () => {
  assert.deepEqual(R.anel(1420, 2000), { numero: 580, rotulo: 'kcal restantes', cor: '#1F5FBF', offset: 102.1 });
  assert.deepEqual(R.anel(2150, 2000), { numero: 150, rotulo: 'kcal acima', cor: '#C2410C', offset: 0 });
});

test('peso: diferença para 7 dias antes', () => {
  const p = R.resumoPeso([
    { data: '2026-11-29', kg: 79.4 }, { data: '2026-11-25', kg: 79.7 }, { data: '2026-11-22', kg: 80 }, { data: '2026-11-15', kg: 81 },
  ]);
  assert.deepEqual(p, { kg: 79.4, diff: -0.6 });
  assert.deepEqual(R.resumoPeso([{ data: '2026-11-29', kg: 80 }]), { kg: 80, diff: null });
});

test('fechar o dia: 5 metas, descanso e limites', () => {
  const meta = { objetivo: 'perda', kcal: 2000, proteina_g: 160, carbo_g: 200, gordura_g: 60, agua_ml: 3500 };
  const base = { meta, nutricao: { kcal: 1850, proteina_g: 162, carbo_g: 230, gordura_g: 51 }, aguaMl: 2000, treino: { duracao_min: 55 }, temRefeicao: true };
  const r = R.fechamento({ ...base, descanso: false });
  assert.deepEqual([r.metas_batidas, r.metas_total, r.completo], [4, 5, true]);
  assert.equal(r.detalhe.agua.ok, false);
  const d = R.fechamento({ ...base, descanso: true });
  assert.deepEqual([d.metas_batidas, d.metas_total, d.detalhe.treino.ok, d.detalhe.treino.descanso], [3, 4, false, true]);
  const kcal = (objetivo, v) => R.fechamento({ ...base, meta: { ...meta, objetivo }, nutricao: { kcal: v } }).detalhe.calorias.ok;
  assert.deepEqual([kcal('perda', 1399), kcal('perda', 1400), kcal('perda', 2000), kcal('perda', 2001)], [false, true, true, false]);
  assert.deepEqual([kcal('manutencao', 1800), kcal('manutencao', 2200), kcal('manutencao', 2201)], [true, true, false]);
  assert.deepEqual([kcal('ganho', 1999), kcal('ganho', 2000)], [false, true]);
  const vazio = R.fechamento({ meta, nutricao: null, aguaMl: 0, treino: null, temRefeicao: false, descanso: false });
  assert.deepEqual([vazio.metas_batidas, vazio.completo], [0, false]);
});

test('corpo: conta igual à da view', () => {
  // 10*82,5 + 6,25*170 - 5*30 + 5 = 1743 (1742,5 arredonda para cima); 1743 * 1,465 = 2554
  assert.deepEqual(R.sugestao({ sexo: 'M', idade: 30, altura: 170, atividade: 'moderado', peso: 82.5, objetivo: 'perda' }),
    { tmb: 1743, gasto: 2553, kcal: 2050, proteina: 165, gordura: 66, carbo: 199 });
  const f = R.sugestao({ sexo: 'F', idade: 25, altura: 163, atividade: 'sedentario', peso: 55, objetivo: 'perda' });
  assert.equal(f.tmb, 1283); // 550 + 1018,75 - 125 - 161
  assert.equal(f.kcal, 1280 ); // gasto 1540 - 500 fica abaixo da TMB: usa a TMB
  assert.equal(R.sugestao({ sexo: 'M', idade: 30, altura: 170, atividade: 'leve', peso: 80, objetivo: 'ganho' }).proteina, 144);
  assert.equal(R.sugestao({ sexo: 'M', idade: null, altura: 170, atividade: 'leve', peso: 80 }), null);
});

test('aviso de meta sugerida: diferença de 100 kcal ou mais', () => {
  const meta = { kcal: 2000 };
  assert.deepEqual([2100, 1900, 2090, 2000].map((k) => R.revisaoSugerida(meta, k)), [2100, 1900, null, null]);
  assert.equal(R.revisaoSugerida(null, 2300), null);
});

test('placar do casal e dias vencidos', () => {
  const f = (user_id, data, metas_batidas, metas_total = 5) => ({ user_id, data, metas_batidas, metas_total });
  assert.equal(R.vencedor(f('a', 'x', 4), f('b', 'x', 3)), 'a');
  assert.equal(R.vencedor(f('a', 'x', 3), f('b', 'x', 3, 4)), 'b'); // 3/4 > 3/5
  assert.equal(R.vencedor(f('a', 'x', 5), f('b', 'x', 4, 4)), 'empate');
  assert.equal(R.vencedor(f('a', 'x', 5), null), null);
  const lista = [
    f('a', '2026-11-23', 4), f('b', '2026-11-23', 2),
    f('a', '2026-11-24', 1), f('b', '2026-11-24', 2),
    f('a', '2026-11-25', 3), f('b', '2026-11-25', 3),
    f('a', '2026-11-26', 3),
    f('a', '2026-11-22', 5), f('b', '2026-11-22', 0),
  ];
  assert.deepEqual(R.diasVencidos(lista, 'a', 'b', '2026-11-29'), { a: 1, b: 1, contados: 3, dias: 7 });
});

test('valores da tabela respeitam as chaves de quem é dono', () => {
  const det = { calorias: { valor: 1420, ok: true }, proteina: { valor: 88, alvo: 110, ok: false }, agua: { valor: 2500, alvo: 2500, ok: true }, treino: { descanso: true } };
  const tudo = { alimentacao: true, agua: true, treinos: true };
  assert.equal(R.valorCelula('calorias', det, tudo), '1.420');
  assert.equal(R.valorCelula('proteina', det, tudo), '88/110 g');
  assert.equal(R.valorCelula('agua', det, tudo), '2,5 L');
  assert.equal(R.valorCelula('treino', det, tudo), 'descanso');
  assert.equal(R.valorCelula('calorias', det, {}), 'não compartilhado');
  assert.equal(R.valorCelula('agua', det, {}), 'não compartilhado');
  // o banco já corta o valor quando a chave está desligada
  assert.equal(R.valorCelula('agua', { agua: { ok: true } }, tudo), 'não compartilhado');
  assert.equal(R.valorCelula('macros', { macros: { ok: false } }, tudo), 'não compartilhado');
  assert.equal(R.valorCelula('treino', { treino: { ok: false, valor: null, descanso: false } }, tudo), '');
});
