# Torre: passo a passo para rodar no seu computador (a partir do repositório)

Este guia leva do zero até o site funcionando no seu navegador, com o servidor na nuvem do Supabase (plano gratuito). Não precisa de Docker.

**Aviso honesto:** o banco (migrações SQL), as funções do servidor e o site foram escritos e testados com bancos simulados, mas **nunca rodaram num Supabase real nem foram instalados com npm**. É provável que algum passo mostre um erro. Quando acontecer, copie a mensagem inteira e me envie; a seção 11 diz onde costumam aparecer.

Tempo estimado: 30 a 45 minutos.

---

## 1. Antes de começar

Você vai precisar de:

1. **Node.js 22 ou mais novo** (a CLI do Supabase exige Node 20+).
   - Baixe a versão **LTS** em https://nodejs.org e instale com as opções padrão.
   - Confirme abrindo um terminal (no Windows, o **PowerShell**; no macOS, o **Terminal**) e digitando:
     ```
     node -v
     ```
     Deve aparecer algo como `v22.x.x`. Se aparecer um número menor que 20, instale o LTS de novo.
2. **Uma conta no Supabase**: https://supabase.com, botão **Start your project**, entrar com GitHub ou e-mail.
3. O repositório da Torre (a pasta `torre` que você baixou ou clonou).

Não instale o Supabase CLI globalmente com `npm install -g supabase`: **isso não é mais suportado**. Neste guia a CLI roda com `npx supabase ...`, que não precisa de instalação. Na primeira vez o npx pergunta se pode baixar o pacote; responda `y`.

---

## 2. Abrir a pasta do projeto

Se você clonou ou descompactou o repositório, tem esta estrutura:

```
torre/
  backend/supabase/   migrações e funções do servidor
  web/                o site
  rules/              o motor de regras (fonte)
  docs/  scripts/  .github/
```

Abra o terminal **dentro da pasta `torre`**:
- Windows: na pasta, clique com o botão direito em um espaço vazio e escolha **Abrir no Terminal**.
- macOS/Linux: `cd ~/torre` (ajuste o caminho).

---

## 3. Criar o projeto no Supabase

1. Entre em https://supabase.com/dashboard e clique em **New project**.
2. Preencha:
   - **Name**: `torre`
   - **Database Password**: crie uma senha forte e **guarde-a** (você vai usá-la no passo 4; ela não aparece de novo).
   - **Region**: a mais próxima de você (por exemplo, South America, São Paulo).
3. Clique em **Create new project** e espere uns 2 minutos até o painel ficar pronto.
4. Anote três coisas:
   - **Project ref**: o código na barra de endereço, `https://supabase.com/dashboard/project/ESTE-CODIGO`.
   - **Project URL**: em **Project Settings, API** (ou **Data API**), no formato `https://ESTE-CODIGO.supabase.co`.
   - **Chave pública**: em **Project Settings, API Keys**, copie a **Publishable key** (começa com `sb_publishable_`). Se o seu painel só mostrar as chaves antigas, serve a chave **anon** (aba *Legacy API Keys*). **Nunca** use a *secret* nem a *service_role* no site.

---

## 4. Ligar a CLI ao projeto

No terminal, entre na pasta do backend:

```
cd backend
```

Rode, um por vez:

```
npx supabase login
```
Abre o navegador para você autorizar. Volte ao terminal quando terminar. (O arquivo `supabase/config.toml` já vem no repositório; não rode `supabase init`.)

```
npx supabase link --project-ref SEU-PROJECT-REF
```
Troque `SEU-PROJECT-REF` pelo código anotado. Quando pedir, digite a **senha do banco** (a do passo 3; o que você digita não aparece na tela).

---

## 5. Criar as tabelas (as migrações)

```
npx supabase db push --remote
```

O `--remote` é obrigatório: sem ele, a CLI tenta o banco local (Docker) e falha com `ECONNREFUSED 127.0.0.1:54322`. A CLI lista as 9 migrações (de `20261017000100_esquema` até `20261017000900_corrige_recursao_biblioteca`) e pergunta se pode aplicar. Responda `Y`.

**Como saber que deu certo:** termina com algo como "Finished supabase db push". No painel do Supabase, em **Table Editor**, devem aparecer tabelas como `campanhas`, `personagens`, `itens`, `biblioteca`, `eventos`.

**Se der erro:** a CLI mostra o nome do arquivo e a linha do problema. As migrações aplicadas antes do erro ficam gravadas. Me envie a mensagem completa; depois de corrigido o arquivo, rode `npx supabase db push --remote` de novo e ele continua de onde parou.

---

## 6. Publicar as funções do servidor

Ainda dentro de `backend`.

**macOS ou Linux (bash):**
```
for f in criar-personagem atributos inventario modificadores penalidades andar coletar desfazer rolar usar-habilidade atacar combate descansar loja melhorias estudar classes especializacoes; do npx supabase functions deploy $f --no-verify-jwt --yes; done
```

**Windows (PowerShell):**
```
foreach ($f in "criar-personagem","atributos","inventario","modificadores","penalidades","andar","coletar","desfazer","rolar","usar-habilidade","atacar","combate","descansar","loja","melhorias","estudar","classes","especializacoes") { npx supabase functions deploy $f --no-verify-jwt --yes }
```

O `--yes` evita a pergunta de confirmação a cada função (sem ele, a CLI pede um "Y" 18 vezes; e em automações, como o GitHub Actions, falha com "Confirmation required"). Cada uma imprime "Deployed Function ...". São **18 funções**; leva alguns minutos.

Sobre o `--no-verify-jwt`: o Supabase pode recusar o login do usuário antes de a função rodar quando o projeto usa as chaves de assinatura novas. As nossas funções conferem o usuário sozinhas (devolvem 401 "Não autenticado" sem login válido), então a verificação extra da plataforma é dispensável.

Se a CLI reclamar que o **Docker não está rodando**, acrescente `--use-api` ao comando (`npx supabase functions deploy $f --no-verify-jwt --yes --use-api`).

**Teste rápido** (troque `SEU-REF`):
```
curl -i -X POST https://SEU-REF.supabase.co/functions/v1/rolar -H "Content-Type: application/json" -d "{}"
```
Deve responder `401` com uma mensagem de "não autenticado". Se responder `404`, a função não foi publicada. No painel, **Edge Functions** deve listar as 18.

---

## 7. Permitir cadastro sem confirmação de e-mail (para testar)

No painel: **Authentication**, na parte de provedores (**Sign In / Providers**), abra **Email** e **desligue "Confirm email"**. Salve.

(Os nomes dos menus mudam um pouco entre versões do painel. Se deixar ligado, cada conta nova só entra depois de clicar no link enviado por e-mail.)

---

## 8. Tempo real

As migrações já ativam o tempo real das tabelas usadas pelo combate, mochila, loja, ofertas, rolagens e chat. Para conferir, no painel vá em **Database, Publications**, abra `supabase_realtime` e veja se constam `eventos`, `combates`, `combate_participantes`, `ofertas`, `personagens`, `itens`, `personagem_habilidades` e `biblioteca`. Se faltar alguma, marque-a ali.

---

## 9. Rodar o site

Volte para a pasta `torre` e entre no site:

```
cd ../web
npm install
```

Crie o arquivo de configuração:

- macOS/Linux: `cp .env.example .env.local`
- Windows (PowerShell): `copy .env.example .env.local`

Abra `.env.local` num editor de texto e preencha (sem aspas, sem espaços):
```
VITE_SUPABASE_URL=https://SEU-REF.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_xxxxxxxx
```

Suba o site:
```
npm run dev
```
Abra o endereço que aparecer, normalmente **http://localhost:5173**.

Observações:
- Se você editar o `.env.local` com o site rodando, pare (`Ctrl+C`) e rode `npm run dev` de novo.
- `npm run dev` **não confere tipos**, então o site abre mesmo com algum erro de tipagem. Para a conferência completa, rode `npm run build`; se aparecerem erros, me envie.
- Para abrir no celular na mesma rede Wi-Fi: `npm run dev -- --host` e use o endereço de rede que ele mostrar (algo como `http://192.168.0.10:5173`).

---

## 10. Primeira sessão de teste

Use **dois navegadores**: o normal (o mestre) e uma janela anônima (o jogador).

**Mestre (janela normal)**
1. Crie uma conta (nome, e-mail, senha de pelo menos 6 caracteres).
2. **Nome da nova campanha**: `Teste`, botão **Criar campanha**. Abra a campanha.
3. Aba **Mesa**: copie o **código de convite**.

**Jogador (janela anônima)**
4. Crie outra conta (outro e-mail), digite o código em **Código de convite** e **Entrar na campanha**.
5. Aba **Ficha**: preencha o personagem e **Criar ficha e rolar os dados**.
6. Toque num valor da bandeja e depois no atributo; repita até acabar. **Confirmar distribuição**, depois **Travar atributos**.

**Mestre**
7. Aba **Biblioteca**:
   - **Criaturas**, **Nova criatura**: nome `Goblin`, deixe os valores padrão, **Salvar**.
   - **Itens**, **Novo item**: nome `Espada`, **Salvar**.
   - **Materiais**, **Novo material**: nome `Erva`, **Salvar**, depois **Colocar no local** com 5 unidades.
8. Aba **Mesa**, **Abrir** a ficha do jogador:
   - **Itens**: entregue a Espada.
   - **Pontos**: envie 3.
   - **Nova habilidade**: escolha uma forma (por exemplo Agulha) e uma composição, motivo `teste`, **Enviar**.

**Jogador**
9. Aba **Habilidades**: aceite a habilidade. Aba **Mochila**: equipe a Espada e colha a Erva em **Ao seu redor**. Aba **Dados**: role `2d6+3` e faça um **Teste** de atributo.

**Combate**
10. Mestre, aba **Combate**: **Novo combate**, adicione o jogador e o Goblin, **Iniciar**. O jogador ataca na vez dele; o mestre usa **Próximo turno**.

---

## 11. Problemas comuns

| O que aparece | Causa provável | O que fazer |
|---|---|---|
| Página em branco ou "Invalid API key" | `.env.local` errado ou site não reiniciado | Confira URL e chave, pare e rode `npm run dev` |
| Cadastro "funciona" mas não entra | Confirmação de e-mail ligada | Passo 7 |
| "new row violates row-level security" ao criar campanha | Migrações não aplicadas por inteiro | Rode `npx supabase db push --remote` de novo e me envie o erro, se houver |
| "Failed to send a request to the Edge Function" ou 404 | Função não publicada ou nome trocado | Passo 6; confira a lista em Edge Functions |
| 401 "Não autenticado" | Sessão vencida | Saia e entre de novo |
| 401 "Invalid JWT" antes da função rodar | Função publicada sem `--no-verify-jwt` | Publique de novo com a flag |
| Combate, loja ou chat não atualizam sozinhos | Tabela fora do tempo real | Passo 8 |
| `ECONNREFUSED 127.0.0.1:54322` ou "Make sure Docker is running" | Faltou `--remote` | Use `npx supabase db push --remote` |
| `db push` pede senha e falha | Senha do banco errada | Redefina em Project Settings, Database e rode `npx supabase link` de novo |
| Porta 5173 ocupada | Outro programa usando | O Vite escolhe outra e mostra no terminal |

Se aparecer erro que não está aqui, me envie: o comando que você rodou, a mensagem completa e em qual passo foi.

---

## 12. Quando eu entregar atualizações

- **Banco:** substitua a pasta `supabase` do backend pela nova e rode `npx supabase db push --remote`; só as migrações novas são aplicadas.
- **Funções:** rode de novo o passo 6 (ou só as funções que mudaram).
- **Site:** substitua `src` e `test` (mantenha o seu `.env.local`), rode `npm install` se o `package.json` mudou.

## 13. Segurança

- No site vai **só** a chave pública (publishable ou anon). A chave *secret*/*service_role* nunca vai em arquivo do site nem para o GitHub. As funções recebem essa chave sozinhas do Supabase.
- Não compartilhe a senha do banco.

## 14. Opcional: rodar tudo na sua máquina, sem a nuvem

Exige **Docker Desktop** instalado e aberto. Dentro de `backend`: `npx supabase start` (a primeira vez baixa imagens e demora), `npx supabase db reset` (aplica as migrações), e em outro terminal `npx supabase functions serve --no-verify-jwt`. O terminal mostra a URL local e a chave; use-as no `.env.local` do site. Em geral é mais simples ficar com a nuvem.
