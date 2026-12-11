# Torre

Mesa online de RPG (sistema "Torre", d20, andares): mestre e jogadores, ficha, habilidades por termos, combate em tempo real, itens, loja, coleta, dados e chat.

```
backend/supabase/   banco (migrações SQL) e funções do servidor (Supabase Edge Functions)
web/                o site (React + TypeScript + Vite)
rules/              o motor de regras em TypeScript (fonte; backend e site usam cópias compiladas)
docs/               guias
scripts/            utilitários
.github/workflows/  testes e publicações automáticas
```

## Guias

- **[docs/github.md](docs/github.md):** subir para o GitHub, publicar no Supabase e no GitHub Pages, ou rodar no Codespaces.
- **[docs/passo-a-passo.md](docs/passo-a-passo.md):** criar o projeto no Supabase e rodar tudo no seu computador.

## Início rápido (no seu computador)

Precisa de Node 22 e de um projeto no Supabase.

```
cd backend
npx supabase login
npx supabase link --project-ref SEU-REF
npx supabase db push --remote
# publicar as funções: veja o passo 6 de docs/passo-a-passo.md

cd ../web
npm install
cp .env.example .env.local     # preencha a URL e a chave
npm run dev
```

## Testes

```
cd rules && npm install && npm test
cd backend/supabase/functions && npm install && npm run typecheck && npm test
cd web && npm install && npm test && npm run build
```

## Estado

Código escrito e testado com bancos simulados. O SQL, as funções e as automações ainda não rodaram num Supabase real. Os erros que aparecerem nos primeiros testes são esperados.
