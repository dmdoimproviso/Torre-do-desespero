# Torre: backend (Supabase)

Banco (4 migrações) + Edge Functions que usam o motor de regras `torre-rules`.
A regra (cálculo) fica no pacote `torre-rules`; o banco guarda estado e garante permissões e atomicidade.

## Estrutura

```
supabase/
  migrations/        0100 esquema · 0200 segurança (RLS) · 0300 funções · 0400 suporte às Edge Functions · 0500 melhorias e classes · 0600 ficha em duas etapas, inventário e auditoria · 0700 modelos de rolagem · 0800 tempo real da biblioteca
  functions/
    _shared/
      regras/        cópia compilada do torre-rules (JS + .d.ts)
      servicos/      lógica pura, testada sem Deno nem Supabase
      db.ts          interface de acesso a dados · db_supabase.ts: implementação real
      http.ts        CORS, autenticação, erros → status HTTP
    criar-personagem/  atributos/  inventario/  modificadores/  penalidades/  andar/  coletar/  desfazer/  rolar/
    usar-habilidade/  atacar/  combate/  descansar/  loja/  melhorias/  estudar/  classes/  especializacoes/
    tests/           78 testes com banco em memória
  tests/permissoes.sql   teste das políticas de acesso (precisa do Postgres)
```

## Funções

| Função | Quem | Corpo (POST, JSON) |
| --- | --- | --- |
| `criar-personagem` | membro | etapa 1 `{acao:"criar", campanha_id, nome, altura_m, peso_kg, ...}` cria a ficha e rola os 11 valores; `{acao:"rascunho", rolagem_id, atribuicao:{FOR:3,...}}` guarda a distribuição parcial; etapa 2 `{acao:"confirmar", rolagem_id, atribuicao}` trava os atributos; mestre: `{acao:"nova-rolagem", personagem_id}` |
| `atributos` | mestre e jogador | mestre `{acao:"conceder", personagem_id, pontos}`; jogador `{acao:"gastar", personagem_id, distribuicao:{FOR:2}}` |
| `inventario` | dono da ficha ou mestre | `{acao:"equipar", personagem_id, item_id, slot}` (elmo, peitoral, braceira, calcas, botas, arma_principal, arma_adicional, escudo), `{acao:"desequipar"}`, `{acao:"mover", local:"carregado"\|"guardado"}` com limite de carga |
| `modificadores` | mestre | `{acao:"aplicar", personagem_id, regra? \| nome, tipo?, efeitos:[{atributo,valor}], duracao_s?}` ou `{acao:"remover", id}` |
| `penalidades` | mestre | `{acao:"sugerir", personagem_id}` e `{acao:"aplicar", personagem_id, desespero?, traco?, perda_moedas?, perda_itens?, bloquear_habilidade?}` |
| `andar` | mestre | `{campanha_id, andar, personagem_ids?}` muda o andar do jogador; os mods do andar passam a valer |
| `coletar` | dono da ficha ou mestre | `{personagem_id, item_id}` espólio simples, moedas ou matéria-prima (teste de SOB) |
| `rolar` | membro (menos observador) | `{campanha_id, tipo:"formula", formula}` (ex.: `4d6kh3`, `5d6>=5`, `11#5d4dl1`, `d20+@modFOR+@maestria`); `{tipo:"modelo", modelo}` (modelo do mestre na biblioteca, tipo `rolagem`); `{tipo:"teste", atributo, dificuldade?}` (d20 + mod no andar + maestria + especialização, com a conta aberta). Opções `visibilidade: "mestre"` (oculta). Só o mestre: `personagem_id`, `cd`, `modo` (vantagem ou desvantagem), `bonus_extra`, `tags_extra`, `visivel_para`. Rola com dados seguros e registra no log |
| `desfazer` | mestre | `{acao:"historico", personagem_id}` e `{acao:"desfazer", evento_id, forcar?}` |
| `usar-habilidade` | jogador (própria ficha) ou mestre | `{combate_id, participante_id, habilidade_id, alvo_ids?, modo?, coberturas?}` (modo e coberturas só o mestre) |
| `atacar` | jogador (própria ficha) ou mestre | `{combate_id, participante_id, alvo_id, duas_maos?, usar_movimento?, modo?, cobertura?, tags_extra?}`: ataque básico, mão limpa (teste de FOR, dano 1d4 × FOR ÷ 10) ou com a arma equipada (teste de MAN, INT no foco mágico; dano pelos dados da arma) |
| `melhorias` | mestre e jogador | mestre: `{acao:"sugerir", habilidade_id}` vê as recomendações do sistema e `{acao:"liberar", habilidade_id, opcoes:[ids]}` escolhe o que o jogador verá; jogador: `{acao:"escolher", oferta_id, opcao_id}` |
| `estudar` | mestre | `{habilidade_id, avancar_relogio?}`: estudo de uma habilidade (1 por dia) |
| `classes` | mestre e jogador | mestre: `{acao:"avaliar"\|"ofertar", personagem_id, classe, motivo?}`; jogador: `{acao:"responder", oferta_id, aceitar}` |
| `especializacoes` | mestre | `{acao:"adicionar", personagem_id, especializacao:{id, nome, largura, atributo, grau, pai?, tags?}, forcar?}` ou `{acao:"remover", personagem_id, id}` |
| `combate` | mestre | `{acao:"adicionar"\|"iniciar"\|"proximo-turno"\|"encerrar", combate_id, participantes?}` |
| `descansar` | mestre | `{campanha_id, horas, qualidade:"viagem"\|"parado"\|"abrigo"\|"sono", personagem_ids?, sem_suprimentos?, avancar_relogio?}` |
| `loja` | dono da ficha ou mestre | `{acao:"comprar"\|"vender", personagem_id, loja_id, item_ref?, item_id?, negociar?}` |

Respostas de erro: `{erro, detalhes?}` com 401 (sem login), 403 (sem permissão), 404, 409 (estado não permite, conflito de versão), 422 (dado inválido).

## O que já faz

- **Criação:** rolagem guardada no servidor (sem rerrolar), distribuição validada, bônus de raça e núcleo, vida e mana calculadas, moedas iniciais.
- **Habilidade em combate:** turno, slot (ação, movimento, reação), recarga, mana, Silenciado, preparo (Carregado), rolagem d20 com crítico, Esquiva e cobertura, armadura e tipos de dano, oposição elemental, absorção, área (uma rolagem, erro = metade), condições com teste de RES ou VON, morte.
- **Morte:** monstro comum → renascimento e sugestão de penalidades ao mestre; NPC nomeado ou outro jogador → morte verdadeira.
- **Turnos:** iniciativa, recargas, mana por turno, dano contínuo, controle (paralisado, sonolento, eletrizante), duração das condições, relógio avança ao fechar a rodada.
- **Concorrência:** cada ação aplica tudo de uma vez no banco com controle de versão (`rev`); se o combate mudou, devolve 409.
- **Ataque básico:** mão limpa ou arma equipada, Rápida (ataque com o movimento a 50%), Versátil, Penetrante, Brutal (1 vez por alvo), Elemental, exigência de atributo (desvantagem se não atendida).
- **Melhorias de habilidade:** o sistema recomenda ao mestre só o que cabe nas regras (teto do tier seguinte, mínimos de mana e recarga pela força da habilidade); o mestre libera; o jogador escolhe uma por nível.
- **Marcas:** uso em combate (1 por uso, máx. 3 por cena) e estudo; subir de nível deixa um rascunho de melhoria para o mestre.
- **Classes:** o mestre propõe, o jogador aceita ou recusa; requisitos são só informativos; habilidades já aprendidas ficam.
- **Especializações:** o mestre adiciona por atributo; valem no teste quando as marcas da especialização estão no contexto (o mestre pode declarar contexto extra).
- **Ficha em duas etapas:** criar a ficha rola os 11 valores no servidor; o jogador distribui (cada valor usado sai da lista) e confirma, o que trava os atributos. Depois, só o mestre muda atributos, ou envia pontos que o jogador distribui.
- **Inventário:** armadura por peças (elmo, peitoral, braçadeira, calças, botas), arma principal, até 2 adicionais, escudo e mochila com limite de carga (FOR × 6 kg, moedas incluídas).
- **Modificadores:** buffs, debuffs e regras do mestre alteram atributos, com prazo no relógio; os mods do andar são calculados em cima dos atributos efetivos.
- **Andar por jogador:** o mestre muda o número do andar de cada jogador (ou de todos).
- **Penalidades:** o mestre aplica Desespero, traço, perda de moedas e itens (viram espólio no local da morte) e bloqueio de habilidade, com avisos quando passa do sugerido.
- **Coleta:** espólio simples sem teste; matéria-prima com teste de SOB, e quem tem experiência no ofício colhe com maestria.
- **Dados:** fórmulas livres, modelos do mestre e testes de atributo, rolados no servidor e registrados no log da mesa (públicos, ocultos ou para escolhidos). As variáveis da fórmula vêm da ficha: atributos efetivos, modificadores no andar, maestria, nível, andar e o bônus de especialização do contexto.
- **Desfazer:** toda mudança da ficha e dos itens é auditada pelo banco; o mestre vê o histórico e desfaz.
- **Loja:** compra e venda atômicas, preço por raridade e rank, negociação (1 por dia por mercador), estoque.

## Ainda não faz (marcado nas respostas como avisos)

Alcance e posição (dependem do mapa); Parede e Muralha; Manter (custo por turno); reações como interrupção de ataque; marcas de uso das armas e melhoria de arma por pontos; rolador de dados e chat; criação de itens e receitas; gerador de andares e masmorras; efeito prático da sobrecarga; modificadores durante o combate em andamento.

## Como rodar

```bash
# 1) banco
supabase start && supabase db reset
psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/permissoes.sql

# 2) testes das funções (Node 22.18 ou mais novo)
cd supabase/functions && npm install && npm test && npm run typecheck   # 68 testes

# 3) servir e publicar
supabase functions serve        # local
supabase functions deploy       # produção
```

As funções usam as variáveis `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY`, que o Supabase já injeta.

## Atualizar as regras

Depois de mudar o `torre-rules`: `npm run build` lá e copie `dist/src/*.js` e `*.d.ts` para `_shared/regras/`.

## Aviso

As migrações, o teste SQL e os arquivos que falam com o Supabase (`db_supabase.ts`, `http.ts`, `*/index.ts`) ainda não rodaram contra um servidor real. A lógica em `servicos/` está testada.
