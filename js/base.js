// Cliente do banco, estado em memória e utilidades de tela.
import { dataSP } from './regras.js';

// Chave pública (publishable): pode ficar no código; quem protege os dados é o banco.
export const URL_BANCO = 'https://lztinqahqsxgmosdxgnk.supabase.co';
const CHAVE_PUBLICA = 'sb_publishable_OTHA9k-oLVkNpigdJ05zjw_g5Nw3oGn';
export const CHAVE_SESSAO = 'sb-lztinqahqsxgmosdxgnk-auth-token';

export const sb = window.supabase ? window.supabase.createClient(URL_BANCO, CHAVE_PUBLICA) : null;

export const S = {
  eu: null,
  tela: 'demandas', // demandas | metas | saude
  sub: 'eu', // eu | casal
  periodo: 'dia', // Saúde: dia | semana | mes
  recuo: 0, // quantas semanas ou meses para trás
  aba: 'hoje',
  filtro: 'todas',
  perfis: {},
  casalId: null,
  parceiroId: null,
  areas: [],
  categorias: [],
  dados: {}, // últimos dados de cada tela, só em memória
};

export const hoje = () => dataSP();

export const $ = (s) => document.querySelector(s);
export const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Só redesenha quando mudou, para não repetir animação nem perder o que está sendo digitado. */
const ultimo = new WeakMap();
export function pintar(el, html) {
  if (ultimo.get(el) === html) return;
  ultimo.set(el, html);
  el.innerHTML = html;
}

export const guardar = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
export const ler = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

let tempoErro;
export function avisar(texto, ms = 3500) {
  const el = $('#aviso-erro');
  el.textContent = texto;
  el.hidden = false;
  clearTimeout(tempoErro);
  tempoErro = setTimeout(() => { el.hidden = true; }, ms);
}
export const semRede = (sim) => { $('#aviso-rede').hidden = !sim; };

export const falhaDeRede = (erro) =>
  !navigator.onLine || /fetch|network|load failed/i.test(String(erro?.message || erro || ''));

/** Resposta do banco: devolve os dados ou lança. */
export function ok({ data, error }) {
  if (error) throw error;
  return data;
}

/** Grava algo e mostra frase curta se falhar. Devolve true/false. */
export async function salvar(fn) {
  try {
    ok(await fn());
    semRede(false);
    return true;
  } catch (e) {
    if (falhaDeRede(e)) semRede(true);
    avisar('Não deu para salvar. Tente de novo.');
    return false;
  }
}
