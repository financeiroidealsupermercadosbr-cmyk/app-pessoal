# app-pessoal

PWA em HTML, CSS e JavaScript puros, sem build. Dados no Supabase, com acesso protegido por RLS.
A chave que aparece no código é a pública (publishable).

## Ao publicar uma mudança

1. Suba o número em `VERSAO` no `sw.js` (sem isso o celular não recebe o aviso de versão nova).
2. `node --test testes/`
3. `git push` (o GitHub Pages publica a branch `main`).

Arquivo novo que o app use precisa entrar na lista `ARQUIVOS` do `sw.js`.
