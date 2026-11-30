// Guarda os arquivos do app. Os dados vêm sempre do banco (nunca passam por aqui).
// A CADA PUBLICAÇÃO: suba o número da versão, senão o celular não recebe o aviso.
const VERSAO = 'pessoal-v11';
const ARQUIVOS = [
  './', 'index.html', 'app.css', 'manifest.webmanifest',
  'js/app.js', 'js/balanco.js', 'js/base.js', 'js/dados.js', 'js/folha.js', 'js/folhas.js', 'js/habitos.js', 'js/historico.js', 'js/icones.js', 'js/leitor.js', 'js/partes.js', 'js/passos.js',
  'js/regras.js', 'js/saude.js', 'js/telas.js',
  'icones/icone-192.png', 'icones/icone-512.png',
];
const BIBLIOTECA = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.2/dist/umd/supabase.js';
const FONTES = 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap';

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSAO);
    await c.addAll([...ARQUIVOS.map((a) => new Request(a, { cache: 'reload' })), BIBLIOTECA]);
    // fontes: guarda a folha e os arquivos latinos; se falhar, o app instala mesmo assim
    try {
      const css = await fetch(FONTES);
      await c.put(FONTES, css.clone());
      const latinas = (await css.text()).split('/* latin */').slice(1)
        .map((b) => b.match(/url\((https:[^)]+)\)/)?.[1]).filter(Boolean);
      await c.addAll([...new Set(latinas)]);
    } catch {}
    // sem skipWaiting: a versão nova espera o toque em "Atualizar"
  })());
});

self.addEventListener('activate', (e) => {
  // claim: já na primeira abertura a página fica controlada, para a próxima versão avisar.
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => { if (e.data === 'ATUALIZAR') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const doApp = url.origin === self.location.origin;
  const deFora = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname);
  if (!doApp && !deFora) return;
  e.respondWith((async () => {
    const c = await caches.open(VERSAO);
    const guardado = await c.match(req.mode === 'navigate' ? 'index.html' : req, { ignoreVary: true });
    if (guardado) return guardado;
    const resposta = await fetch(req);
    if (deFora && resposta.ok) c.put(req, resposta.clone());
    return resposta;
  })());
});
