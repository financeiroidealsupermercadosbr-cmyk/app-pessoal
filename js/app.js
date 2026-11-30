import { S, sb, $, pintar, hoje, ler as lerLocal, salvar, avisar, semRede, falhaDeRede, CHAVE_SESSAO } from './base.js';
import { carregarPessoas, ler } from './dados.js';
import * as T from './telas.js';
import * as F from './folhas.js';
import * as H from './saude.js';
import { marcarHabito, meusHabitos } from './habitos.js';
import { fecharFolha, aoSalvar } from './folha.js';

const topo = $('#topo');
const conteudo = $('#conteudo');
const rodape = $('#rodape');
let logado = false;

/* ---------- Desenho ---------- */
function desenhar() {
  if (!logado) return;
  const tela = T.montar();
  pintar(topo, tela.topo);
  pintar(conteudo, tela.conteudo);
  pintar(rodape, T.rodape());
}

/* ---------- Dados ---------- */
const pedidos = {};
async function recarregar(chave = T.chaveDaTela()) {
  if (!logado) return;
  const n = (pedidos[chave] = (pedidos[chave] || 0) + 1);
  const inicio = performance.now();
  try {
    if (!Object.keys(S.perfis).length) await pessoas();
    const dados = await ler(chave);
    if (n !== pedidos[chave] || !logado) return;
    S.dados[chave] = dados;
    semRede(false);
    desenhar();
    (window.__tempos ||= {})[chave] = Math.round(performance.now() - inicio);
  } catch (e) {
    if (n !== pedidos[chave] || !logado) return;
    if (falhaDeRede(e)) semRede(true);
    else avisar('Não deu para carregar. Tente de novo.');
    desenhar();
  }
}

let buscandoPessoas = null;
function pessoas() {
  buscandoPessoas ||= carregarPessoas().finally(() => { buscandoPessoas = null; });
  return buscandoPessoas;
}

function trocar(mudanca) {
  const antes = T.chaveDaTela();
  esconderDesfazer();
  Object.assign(S, mudanca);
  desenhar();
  if (T.chaveDaTela() !== antes) {
    conteudo.scrollTop = 0;
    recarregar();
  }
}

/* ---------- Ações ---------- */
async function marcar(id) {
  const d = S.dados.demandas?.find((x) => x.id === id);
  if (!d) return;
  const antes = { feita: d.feita, feita_em: d.feita_em };
  d.feita = !d.feita;
  d.feita_em = d.feita ? new Date().toISOString() : null;
  desenhar();
  // uma leitura antiga ainda a caminho não pode desfazer o toque
  pedidos.demandas = (pedidos.demandas || 0) + 1;
  if (!(await salvar(() => sb.from('demandas').update({ feita: d.feita }).eq('id', id)))) {
    Object.assign(d, antes);
    desenhar();
    return;
  }
  recarregar('demandas');
}

async function anotar() {
  const campo = $('#anotar');
  const titulo = campo.value.trim();
  if (!titulo) { campo.focus(); return; }
  if (!S.areas.length) await recarregar('demandas');
  campo.blur();
  F.novaDemanda(titulo, S.aba, () => {
    const atual = $('#anotar');
    if (atual) atual.value = '';
  });
}

/* ---------- Água, com Desfazer por 5 segundos ---------- */
let bebendo = false;
let tempoDesfazer = 0;
function esconderDesfazer() {
  clearTimeout(tempoDesfazer);
  $('#aviso-desfazer').hidden = true;
}
async function agua() {
  if (bebendo) return;
  bebendo = true;
  let id = null;
  const feito = await salvar(async () => {
    const r = await sb.from('agua').insert({ user_id: S.eu, data: hoje(), ml: 250 }).select('id').single();
    id = r.data?.id;
    return r;
  });
  if (feito) {
    esconderDesfazer();
    $('#aviso-desfazer').hidden = false;
    tempoDesfazer = setTimeout(esconderDesfazer, 5000);
    $('#btn-desfazer').onclick = async () => {
      esconderDesfazer();
      if (await salvar(() => sb.from('agua').delete().eq('id', id))) recarregar('saude');
    };
    await recarregar('saude');
  }
  bebendo = false;
}

const demandaDe = (id) => S.dados.demandas?.find((x) => x.id === id);
const acoes = {
  tela: (v) => trocar({ tela: v }),
  sub: (v) => trocar({ sub: v }),
  periodo: (v) => trocar({ periodo: v, recuo: 0 }),
  recuo: (v) => trocar({ recuo: Math.max(0, S.recuo + Number(v)) }),
  barra: (v) => { $('#barra-valor').textContent = v; },
  aba: (v) => trocar({ aba: v }),
  filtro: (v) => trocar({ filtro: v }),
  marcar,
  'ver-demanda': (id) => { const d = demandaDe(id); if (d) F.verDemanda(d); },
  'ver-meta': (id) => {
    const d = S.dados.metas;
    const m = d?.metas.find((x) => x.id === id);
    if (m) F.verMeta(m, d.treinosSemana, d.ligadas.filter((x) => x.meta_id === id));
  },
  'nova-meta': () => F.formMeta(),
  'metas-saude': () => H.formMetasSaude(),
  refeicao: () => H.refeicao(),
  treino: () => H.treino(),
  agua,
  registrar: H.registrar,
  'fechar-dia': async () => { await recarregar('saude'); H.fecharDia(); },
  compartilhar: () => H.compartilhamento(),
  habitos: () => meusHabitos(),
  habito: (id) => marcarHabito(id, { desenhar, recarregar: () => recarregar('saude') }),
};

$('#app').addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-acao]');
  if (alvo && !alvo.disabled) acoes[alvo.dataset.acao](alvo.dataset.v);
});
$('#app').addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-acao][role]')) {
    e.preventDefault();
    e.target.click();
  }
});
$('#app').addEventListener('submit', (e) => {
  e.preventDefault();
  if (e.target.id === 'form-anotar') anotar();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecharFolha(); });

aoSalvar(() => recarregar());
H.aoSair(() => sairDaConta());

/* ---------- Login ---------- */
function telaLogin() {
  logado = false;
  fecharFolha();
  esconderDesfazer();
  pintar(rodape, '');
  pintar(topo, `<div class="topo-seguro" style="background: #1F5FBF; color: #FFFFFF; padding: 24px 20px 20px; display: flex; flex-direction: column; gap: 4px">
    <span style="font-size: 13px; color: #DCE7FA">Demandas, metas e saúde</span>
    <span style="font-size: 24px; font-weight: 700">Pessoal</span>
  </div>`);
  pintar(conteudo, '');
  pintar(conteudo, `<div class="corpo"><form id="form-login" class="cartao" style="padding: 16px; gap: 12px" novalidate>
    <label class="campo"><span>E-mail</span><input name="email" type="email" autocomplete="username" inputmode="email" autocapitalize="none"></label>
    <label class="campo"><span>Senha</span><input name="senha" type="password" autocomplete="current-password"></label>
    <button type="submit" class="principal">Entrar</button>
    <div class="erro-folha" role="alert"></div>
  </form></div>`);
  const form = $('#form-login');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const aviso = form.querySelector('.erro-folha');
    const botao = form.querySelector('button');
    const email = form.elements.email.value.trim();
    const password = form.elements.senha.value;
    if (!email || !password) { aviso.textContent = 'Informe o e-mail e a senha.'; return; }
    botao.disabled = true;
    aviso.textContent = '';
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error) aviso.textContent = falhaDeRede(error) ? 'Sem conexão. Tente de novo.' : 'E-mail ou senha não conferem.';
      else entrar(data.session.user.id);
    } catch {
      aviso.textContent = 'Não deu para entrar. Tente de novo.';
    }
    botao.disabled = false;
  });
}

function limpar() {
  Object.assign(S, { eu: null, tela: 'demandas', sub: 'eu', periodo: 'dia', recuo: 0, aba: 'hoje', filtro: 'todas', perfis: {}, casalId: null, parceiroId: null, areas: [], categorias: [], dados: {} });
}

function entrar(id) {
  if (logado && S.eu === id) return;
  if (S.eu !== id) limpar();
  S.eu = id;
  logado = true;
  desenhar();
  recarregar();
}

async function sairDaConta() {
  logado = false;
  try { await sb.auth.signOut({ scope: 'local' }); } catch {}
  limpar();
  telaLogin();
}

/* ---------- Volta para a tela, rede, dia novo ---------- */
let ultimaVolta = 0;
function voltou() {
  if (document.visibilityState !== 'visible' || Date.now() - ultimaVolta < 1000) return;
  ultimaVolta = Date.now();
  if (logado) {
    desenhar(); // a data pode ter mudado
    recarregar();
  } else if (sb) iniciar();
  verificarVersao?.();
}
document.addEventListener('visibilitychange', voltou);
window.addEventListener('focus', voltou);
window.addEventListener('online', () => { semRede(false); ultimaVolta = 0; voltou(); });
window.addEventListener('offline', () => semRede(true));
let diaVisto = hoje();
setInterval(() => {
  if (hoje() === diaVisto) return;
  diaVisto = hoje();
  desenhar();
  recarregar();
}, 60000);

/* ---------- Versão nova: só avisa; troca quando tocar em Atualizar ---------- */
let verificarVersao = null;
async function registrarSW() {
  if (!('serviceWorker' in navigator)) return;
  let pedido = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (pedido) location.reload(); });
  try {
    const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    const avisarVersao = () => {
      const nova = reg.waiting;
      if (!nova || !navigator.serviceWorker.controller) return;
      $('#aviso-versao').hidden = false;
      $('#btn-atualizar').onclick = () => {
        pedido = true;
        (reg.waiting || nova).postMessage('ATUALIZAR');
      };
    };
    avisarVersao();
    reg.addEventListener('updatefound', () => {
      const novo = reg.installing;
      novo?.addEventListener('statechange', () => { if (novo.state === 'installed') avisarVersao(); });
    });
    verificarVersao = () => reg.update().catch(() => {});
    setInterval(verificarVersao, 30 * 60000);
  } catch {}
}

/* ---------- Início ---------- */
function semBiblioteca() {
  pintar(conteudo, '<div class="corpo"><div class="vazio">Sem conexão</div></div>');
  semRede(true);
  window.addEventListener('online', () => location.reload(), { once: true });
}

async function iniciar() {
  const { data } = await sb.auth.getSession().catch(() => ({ data: {} }));
  if (data?.session) return entrar(data.session.user.id);
  // sem internet e com a sessão guardada: não manda para o login
  const guardada = lerLocal(CHAVE_SESSAO);
  if (guardada && !navigator.onLine) {
    try {
      const id = JSON.parse(guardada).user.id;
      entrar(id);
      semRede(true);
      return;
    } catch {}
  }
  telaLogin();
}

registrarSW();
if (!sb) semBiblioteca();
else {
  sb.auth.onAuthStateChange((evento) => {
    if (evento === 'SIGNED_OUT' && logado) setTimeout(() => { limpar(); telaLogin(); }, 0);
  });
  iniciar();
}
