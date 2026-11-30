// Leitura do banco: uma consulta por bloco, em paralelo.
// Atenção: o banco também devolve o que o outro compartilhou, por isso o filtro por usuário.
import * as R from './regras.js';
import { S, sb, ok, hoje } from './base.js';
import { COLUNAS_DEMANDA, ordenar } from './passos.js';
import { lerHistorico } from './historico.js';
import { lerBalanco } from './balanco.js';

const meu = (tabela, colunas) => sb.from(tabela).select(colunas).eq('user_id', S.eu);

export async function carregarPessoas() {
  const [perfis, membros] = await Promise.all([
    sb.from('perfis').select('id,nome,inicial,cor').then(ok),
    sb.from('casal_membros').select('casal_id,user_id').then(ok),
  ]);
  S.perfis = Object.fromEntries(perfis.map((p) => [p.id, p]));
  const minha = membros.find((m) => m.user_id === S.eu);
  const outro = minha && membros.find((m) => m.casal_id === minha.casal_id && m.user_id !== S.eu);
  S.casalId = outro ? minha.casal_id : null;
  S.parceiroId = outro ? outro.user_id : null;
}

const lerAreas = () => sb.from('areas').select('dono_id,chave,nome,sigla,cor,fundo,ordem,ativa').then(ok)
  .then((l) => { S.areas = R.juntarPorChave(l, S.eu); });
const lerCategorias = () => sb.from('meta_categorias').select('dono_id,chave,nome,cor,ordem,ativa').then(ok)
  .then((l) => { S.categorias = R.juntarPorChave(l, S.eu); });

/** Só as principais (pai_id vazio), cada uma com os seus passos. */
async function lerPrincipais(segunda) {
  const principais = await sb.from('demandas').select(COLUNAS_DEMANDA)
    .is('pai_id', null)
    .or(`feita.eq.false,feita_em.gte.${R.inicioDoDiaSP(segunda)}`)
    .order('criado_em')
    .then(ok);
  const passos = principais.length
    ? await sb.from('demandas').select(COLUNAS_DEMANDA).in('pai_id', principais.map((d) => d.id)).then(ok)
    : [];
  return principais.map((d) => ({ ...d, passos: ordenar(passos.filter((p) => p.pai_id === d.id)) }));
}

const leitores = {
  async demandas() {
    const segunda = R.segundaDe(hoje());
    const [lista] = await Promise.all([
      lerPrincipais(segunda),
      lerAreas(),
    ]);
    return lista;
  },

  async metas() {
    const dia = hoje();
    const [metas, ligadas, treinos] = await Promise.all([
      sb.from('metas').select('id,dono_id,casal_id,titulo,categoria,area,prazo,alvo,atual,unidade,fonte_auto,criado_em')
        .eq('ativa', true).order('criado_em').then(ok),
      sb.from('demandas').select('meta_id,feita,quando').is('pai_id', null).not('meta_id', 'is', null).then(ok),
      meu('treinos', 'id').gte('data', R.segundaDe(dia)).lte('data', dia).then(ok),
      lerCategorias(),
      lerAreas(),
    ]);
    return { metas, ligadas, treinosSemana: treinos.length };
  },

  async saude() {
    const dia = hoje();
    const [metas, nutricao, agua, treinos, atividade, pesos, refeicoes, fechado, corpo, vcorpo, plano, habitos, registros] = await Promise.all([
      meu('saude_metas', '*').lte('vigente_desde', dia).order('vigente_desde', { ascending: false }).limit(1).then(ok),
      meu('v_nutricao_dia', '*').eq('data', dia).then(ok),
      meu('v_agua_dia', 'ml').eq('data', dia).then(ok),
      meu('treinos', 'modalidade,descricao,duracao_min,criado_em').eq('data', dia).order('criado_em', { ascending: false }).limit(1).then(ok),
      meu('atividade_dia', 'passos,kcal_total').eq('data', dia).then(ok),
      meu('peso', 'kg,data,criado_em').order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(60).then(ok),
      meu('refeicoes', 'id').eq('data', dia).limit(1).then(ok),
      meu('fechamentos', 'detalhe').eq('data', dia).then(ok),
      meu('corpo', 'sexo,nascimento,idade_informada,altura_cm,peso_informado_kg,atividade').then(ok),
      meu('v_corpo', 'idade,peso_kg,peso_data,tmb_kcal,gasto_kcal,kcal_sugerida').then(ok),
      meu('plano_treino', 'dia_semana,titulo,descanso,exercicios').order('dia_semana').then(ok),
      meu('habitos', 'id,nome,vezes_semana,ativo').order('criado_em').order('nome').then(ok),
      // desde o domingo anterior: na segunda, a noite de ontem ainda precisa aparecer marcada
      meu('habito_registros', 'habito_id,data').gte('data', R.somaDias(R.segundaDe(dia), -1)).then(ok),
    ]);
    return {
      dia,
      meta: R.metaVigente(metas, dia),
      nutricao: nutricao[0] || null,
      aguaMl: Number(agua[0]?.ml || 0),
      treino: treinos[0] || null,
      passos: atividade[0]?.passos ?? null,
      gastoMedido: atividade[0]?.kcal_total ?? null,
      pesos,
      temRefeicao: refeicoes.length > 0,
      descanso: !!fechado[0]?.detalhe?.treino?.descanso,
      fechado: fechado.length > 0,
      corpo: corpo[0] || null,
      vcorpo: vcorpo[0] || null,
      plano,
      habitos,
      registros,
      planoHoje: plano.find((p) => p.dia_semana === R.diaSemana(dia)) || null,
    };
  },

  async casal() {
    if (!S.casalId) return { fechamentos: [], chaves: [], habitos: [], noites: [], balanco: null };
    const dia = hoje();
    const ids = [S.eu, S.parceiroId];
    const [fechamentos, chaves, habitos, noites, balanco] = await Promise.all([
      // o banco entrega o meu completo e o do outro só com o que ele compartilha
      sb.rpc('placar_casal', { p_de: R.segundaDe(dia), p_ate: dia }).then(ok),
      sb.from('compartilhamento').select('user_id,placar,treinos,agua,peso,alimentacao').in('user_id', ids).then(ok),
      sb.from('habitos').select('id,user_id,nome').in('user_id', ids).then(ok),
      sb.from('habito_registros').select('habito_id,user_id').in('user_id', ids).eq('data', R.somaDias(dia, -1)).then(ok),
      lerBalanco(ids, dia, dia),
    ]);
    return { fechamentos, chaves, habitos, noites, balanco };
  },
};

export const ler = (tela) => (tela.startsWith('hist:') ? lerHistorico(tela) : leitores[tela]());
