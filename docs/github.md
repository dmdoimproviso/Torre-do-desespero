# Torre no GitHub: subir o código e fazer o GitHub rodar por você

Este guia leva o projeto para um repositório do GitHub e liga três automações:

1. **Testes** a cada envio (motor de regras, funções do servidor e site, incluindo a conferência de tipos do site).
2. **Publicação no Supabase** (tabelas e funções) quando algo muda em `backend/`.
3. **Publicação do site** no GitHub Pages quando algo muda em `web/`.

Há também a opção de **rodar o site dentro do navegador com o Codespaces**, sem instalar nada no seu computador.

**Aviso honesto:** nada disso foi executado de verdade ainda (nem o Supabase, nem as automações, nem o `npm install`). Os testes automáticos do GitHub vão mostrar na hora o que precisa de ajuste, principalmente a conferência de tipos do site, que nunca foi rodada. Se algo ficar vermelho, abra a execução em **Actions**, copie o texto do erro e me envie.

Tempo estimado: 30 minutos.

---

## 1. Preparar o computador

1. Instale o **Git**: https://git-scm.com/downloads (no macOS, `xcode-select --install` também serve). Confirme com:
   ```
   git --version
   ```
2. Diga ao Git quem você é (uma vez só):
   ```
   git config --global user.name "Seu Nome"
   git config --global user.email "seu-email@exemplo.com"
   ```
   Use o mesmo e-mail da conta do GitHub.
3. Tenha uma conta em https://github.com.

---

## 2. Criar o repositório no GitHub

1. Em https://github.com/new:
   - **Repository name**: `torre`
   - **Private** (recomendado) ou **Public**. Atenção: no plano gratuito, o **GitHub Pages só funciona em repositório público**. Se quiser o site publicado pelo GitHub, escolha Public. Se preferir privado, rode o site localmente ou pelo Codespaces (seção 6).
   - **Não** marque "Add a README", ".gitignore" nem "license". O repositório precisa nascer vazio.
2. Clique em **Create repository**.

---

## 3. Enviar os arquivos

Descompacte o `torre-repositorio.zip`. Você terá uma pasta `torre`. Abra o terminal **dentro dela**.

**Caminho A: com o GitHub CLI (mais simples)**

1. Instale o GitHub CLI: https://cli.github.com
2. Entre na sua conta:
   ```
   gh auth login
   ```
   Escolha **GitHub.com**, **HTTPS** e **Login with a web browser**, e siga o código que aparece.
3. Crie o repositório e envie tudo de uma vez (use este caminho **em vez** do passo 2 acima):
   ```
   git init -b main
   git add .
   git commit -m "Primeira versão da Torre"
   gh repo create torre --private --source=. --remote=origin --push
   ```
   Troque `--private` por `--public` se quiser o GitHub Pages.

**Caminho B: só com o Git**

```
git init -b main
git add .
git commit -m "Primeira versão da Torre"
git remote add origin https://github.com/SEU-USUARIO/torre.git
git push -u origin main
```
O GitHub não aceita mais a senha da conta no `git push`. No Windows e no macOS, o Git abre uma janela do navegador para você entrar. Se pedir usuário e senha no terminal, use como senha um **token pessoal**: GitHub, Settings, Developer settings, Personal access tokens, gere um com permissão `repo`.

Pronto: o código está no GitHub. Recarregue a página do repositório para ver as pastas `backend`, `web`, `rules`, `docs` e `scripts`.

**Primeira execução:** o envio dispara os testes (aba **Actions**) e também a publicação no Supabase, que **vai falhar** nesta primeira vez, porque os segredos ainda não existem. Isso é esperado; a seção 4 resolve.

---

## 4. Ligar o GitHub ao Supabase

Antes disso, crie o projeto no Supabase (passo 3 do `docs/passo-a-passo.md`) e anote o **Project ref**, a **senha do banco**, a **URL** e a **chave publishable**.

1. No Supabase, gere um **token de acesso**: https://supabase.com/dashboard/account/tokens, **Generate new token**, nome `github-torre`. Copie (aparece uma vez só).
2. No GitHub, no repositório: **Settings, Secrets and variables, Actions**.
3. Aba **Secrets**, **New repository secret**, três vezes:

   | Nome | Valor |
   |---|---|
   | `SUPABASE_ACCESS_TOKEN` | o token do passo 1 |
   | `SUPABASE_DB_PASSWORD` | a senha do banco |
   | `SUPABASE_PROJECT_ID` | o Project ref |

4. Aba **Variables**, **New repository variable**, duas vezes (são públicas por natureza e entram no site):

   | Nome | Valor |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://SEU-REF.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | a chave `sb_publishable_...` (ou a anon antiga) |

5. Vá em **Actions**, escolha **Publicar no Supabase** e clique em **Run workflow**. Ele aplica as 9 migrações e publica as 18 funções. Se você já tinha feito isso pela linha de comando, ele só confirma que não há nada novo.
6. No Supabase, desligue **Confirm email** em Authentication (veja o passo 7 do `docs/passo-a-passo.md`) para poder testar com contas falsas.

A partir daí, **todo envio que mudar algo em `backend/` publica sozinho**.

---

## 5. Publicar o site no GitHub Pages

1. No repositório: **Settings, Pages**. Em **Build and deployment, Source**, escolha **GitHub Actions**.
2. Vá em **Actions**, **Publicar o site**, **Run workflow**.
3. Quando terminar (verde), o endereço é:
   ```
   https://SEU-USUARIO.github.io/torre/
   ```
4. No Supabase, em **Authentication, URL Configuration**, ponha esse endereço em **Site URL** e também em **Redirect URLs**. Sem isso, links de e-mail (confirmação, recuperação de senha) apontam para o lugar errado.

A partir daí, **todo envio que mudar algo em `web/` republica o site**.

---

## 6. Rodar dentro do navegador, sem instalar nada (Codespaces)

1. No repositório: botão verde **Code**, aba **Codespaces**, **Create codespace on main**.
2. Espere abrir o editor no navegador (a primeira vez leva alguns minutos; ele já roda `npm install` no site).
3. No terminal do Codespaces:
   ```
   cd web
   cp .env.example .env.local
   ```
   Abra `web/.env.local` e preencha a URL e a chave do Supabase (como no passo 9 do `docs/passo-a-passo.md`).
4. Rode:
   ```
   npm run dev
   ```
   O Codespaces avisa que a porta **5173** foi aberta; clique em **Open in Browser**.

O Codespaces tem uma cota gratuita mensal. Pare o Codespace quando terminar (menu do Codespace, **Stop**) para não gastar a cota.

---

## 7. O dia a dia

Cada mudança segue o mesmo ritmo:
```
git add .
git commit -m "O que mudou"
git push
```
- Mudou `backend/`: o GitHub publica no Supabase.
- Mudou `web/`: o GitHub republica o site.
- Todo envio roda os testes. Se algo ficar vermelho, a aba **Actions** mostra o erro.

Quando eu entregar atualizações em `.zip`, copie os arquivos novos por cima das pastas do repositório, depois `git add .`, `git commit` e `git push`.

**Motor de regras:** `rules/` é a fonte; `backend/` e `web/` guardam cópias compiladas. Se mudar algo em `rules/src`, rode `bash scripts/sincronizar-regras.sh` e envie as três pastas. A automação confere se as cópias estão em dia.

**Arquivos de versões (`package-lock.json`):** depois do primeiro `npm install` em cada pasta (`rules`, `web`, `backend/supabase/functions`), faça `git add .` e envie também os `package-lock.json` que surgirem. Eles fixam as versões e deixam as automações mais rápidas e previsíveis.

---

## 8. Segurança

- **Nunca** envie `.env.local`, a senha do banco nem as chaves *secret* ou *service_role* para o repositório. O `.gitignore` já ignora os `.env`.
- Segredos ficam em **Settings, Secrets**. Só a URL e a chave **publishable** entram como variáveis.
- Se vazar um token ou senha: revogue o token no Supabase e troque a senha do banco em **Project Settings, Database**.

---

## 9. Problemas comuns

| O que aparece | Causa provável | O que fazer |
|---|---|---|
| `git push` pede senha e rejeita | O GitHub não aceita a senha da conta | Use `gh auth login` ou um token pessoal |
| Fiz `git push` e deu "rejected" ou "non-fast-forward" | Criou o repositório com README | Apague e recrie vazio, ou rode `git pull origin main --rebase` e envie de novo |
| **Publicar no Supabase** falha em "Ligar ao projeto" | Segredo faltando ou token sem permissão | Confira os 3 segredos e gere um token novo |
| **Publicar no Supabase** falha em "Aplicar as migrações" com `ECONNREFUSED 127.0.0.1:54322` | Faltou `--remote` no comando | Já corrigido no fluxo desta versão: use `supabase db push --yes --remote` |
| **Publicar no Supabase** falha em "Publicar as funções" com "Confirmation required" | Faltou `--yes` no deploy | Já corrigido nesta versão: `supabase functions deploy NOME --no-verify-jwt --yes` |
| **Publicar no Supabase** falha em "Aplicar as migrações" com erro de SQL | Erro numa migração | Abra o log e me envie o erro |
| **Testes**, job **Site**, passo `npm run build` falha | Erro de tipos que nunca foi conferido | Me envie o texto do erro |
| **Publicar o site** falha em "configure-pages" | Pages não está em "GitHub Actions" ou repositório privado no plano gratuito | Seção 5, passo 1; ou torne o repositório público |
| Site abre em branco | Variáveis `VITE_...` ausentes ou erradas | Confira as variáveis e rode **Publicar o site** de novo |
| Site abre mas o login falha | Endereço do Pages fora das URLs do Supabase | Seção 5, passo 4 |
| **Cópias do motor** falha | `rules/src` mudou sem sincronizar | `bash scripts/sincronizar-regras.sh` e envie |
