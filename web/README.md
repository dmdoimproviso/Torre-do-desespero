# Torre: site (primeira etapa)

React + TypeScript + Vite, falando com o Supabase e com as Edge Functions do pacote `torre-backend`.

## O que já está nesta etapa

- **Entrada:** criar conta e entrar (e-mail e senha).
- **Campanhas:** listar, criar e entrar com o código de convite.
- **Ficha:** criar o personagem (rola os 11 valores no servidor), **distribuir os valores** (cada valor usado sai da bandeja, o progresso fica salvo, e a confirmação trava os atributos) e ver a ficha pronta, com o modificador de cada atributo no andar e os botões `+` quando o mestre envia pontos.
- **Mesa (mestre):** código de convite e fichas dos jogadores, com envio de pontos de atributo.
- **Mochila:** carga (peso levado contra `FOR × 6 kg`, com o aviso de sobrecarregado), defesa total das peças equipadas, os 8 espaços de equipamento (elmo, peitoral, braçadeira, calças, botas, arma principal, 2 armas adicionais, escudo), lista da mochila e do guardado. Equipar, tirar, guardar e trazer chamam o servidor, que valida peso, espaços e mãos. A tela atualiza em tempo real.
- **Combate:** ordem de iniciativa em tempo real com a vez destacada, vida e mana dos jogadores, faixa de vida dos monstros, condições, os espaços de ação, movimento e reação, ataque básico, habilidades com recarga, escolha de alvo e registro do combate. O mestre cria o combate, adiciona jogadores do andar e criaturas da biblioteca, inicia (sorteio de iniciativa), passa o turno e encerra, e vê a vida real de todos.
- **Mesa do mestre:** além do convite, **mudar o andar** (de todos ou de jogadores escolhidos, mostrando o modificador de cada atributo antes e depois) e, em cada ficha, quatro ferramentas: **Pontos** (enviar pontos de atributo), **Modificadores** (buffs, debuffs e regras da biblioteca, com duração em horas do relógio, e remoção), **Penalidades** (sugestão da tabela e aplicação de Desespero, traço, perda de moedas e itens, bloqueio de habilidade, com avisos quando passa do sugerido) e **Histórico** (toda mudança da ficha e dos itens, com Desfazer; se o campo mudou de novo, pede confirmação).
- **Biblioteca (mestre):** editor de **criaturas** (11 atributos, peso, defesas e elementos cobertos, limite de AGI, núcleos, Desespero base e os atributos que ele reforça, NPC nomeado, habilidades montadas com o construtor por termos, e uma prévia de vida, mana, esquiva e redução de dano no andar escolhido), de **classes** (descrição, visibilidade aos jogadores, termos que concede e requisitos informativos) e de **regras de modificador** (buffs e debuffs reutilizáveis). Criar, editar e excluir; o histórico de versões é guardado pelo banco. 
- **Itens, materiais e lojas (mestre):** o editor de **itens** cobre armas (categoria, dano, qualidade), peças de armadura (elmo, peitoral, braçadeira, calças, botas, categoria, elementos cobertos), escudos, consumíveis e outros, com raridade, rank, peso, preço base e bônus de atributo enquanto equipado. O de **materiais** define categoria (mineral, vegetal, madeira, parte de animal ou de monstro), raridade, andar, biomas e marcas, e tem **Colocar no local**, que cria um ponto de coleta com N unidades. O de **lojas** define andar, raridade máxima, renovação e o estoque (quantidade e preço fixo opcionais, com o preço calculado pela raridade e pelo rank). Na ficha de cada jogador, a aba **Itens** entrega itens da biblioteca e remove o que for preciso (tudo no histórico, com desfazer).
- **Loja (jogador):** escolhe o mercador, compra (com a opção de tentar negociar, uma vez por dia) e vende o que tem preço, vendo o resultado em uma frase.
- **Ao seu redor (jogador, na Mochila):** espólios e pontos de coleta que o mestre colocou no local. Espólio simples e moedas são pegos sem teste; matéria-prima exige o teste de Sobrevivência, e quem tem experiência no ofício colhe com maestria.
- **Dados e chat (aba Dados):** três formas de rolar. **Fórmula** livre (`2d6+3`, `4d6kh3`, `2d20kh1`, `5d6>=5`, `3d6!`, `11#5d4dl1`, `d20+@modFOR+@maestria`, com ajuda e exemplos tocáveis), **Teste** de atributo (d20 + modificador no andar + maestria + especialização, contra uma dificuldade ou sem CD, com a conta aberta e a chance de sucesso) e **Modelos** do mestre (fórmulas prontas, editadas em Biblioteca, Rolagens). O mestre ainda escolhe a ficha que rola, a CD numérica, vantagem ou desvantagem, bônus extra e contexto. Qualquer um pode rolar só para o mestre. Embaixo, o registro da mesa em tempo real e o chat.
- **Criar a ficha com classe, raça e núcleo:** os campos aparecem quando a biblioteca tem opções visíveis aos jogadores.
- **Habilidades (jogador):** lista com nível e barra de marcas (10 × nível), melhorias já escolhidas, resumo calculado (dano, mana, recarga, alcance), aviso de melhoria a escolher e de habilidade bloqueada. No topo, **"Do mestre para você"**: novas habilidades (com o resumo calculado), melhorias (o jogador escolhe uma das opções que o mestre liberou, com a prévia de cada uma), propostas de classe e itens, cada um com Aceitar e Recusar. Embaixo, as **especializações separadas por atributo**.
- **Habilidades (mestre), na ficha do jogador:** **Habilidades** (progresso, Estudar por 1 hora, recomendação do sistema para a melhoria e liberação das opções escolhidas), **Nova habilidade** (construtor por termos com o resumo calculado ao vivo pelo motor de regras, nome sugerido, envio como oferta), **Especializações** (adicionar e remover, agrupadas por atributo, com pai, grau e marcas de contexto) e **Classe** (ver requisitos e enviar a proposta).

## Como rodar

1. Aplique as migrações e publique as funções do `torre-backend` no seu projeto Supabase.
2. Copie `.env.example` para `.env.local` e preencha a URL e a chave anon do projeto.
3. `npm install` e depois `npm run dev`. Abra o endereço no celular ou no computador.
4. `npm test` roda os testes da lógica (distribuição, mochila, registro do combate, ferramentas do mestre, habilidades, biblioteca, itens, loja e dados, 51 testes). `npm run build` confere os tipos e gera o site.

Em Authentication do Supabase, desligue a confirmação de e-mail enquanto estiver testando, ou use um e-mail real.

## Estrutura

```
src/
  api.ts            cliente Supabase e chamada às Edge Functions
  distribuicao.ts   lógica da bandeja de valores (testada)
  mochila.ts        espaços, defesa e carga (testada)
  combate.ts        registro do combate e rótulos (testada)
  mestre.ts         histórico, penalidades e andar do mestre (testada)
  habilidades.ts    construtor por termos, progresso e especializações (testada)
  biblioteca.ts     criaturas, classes e regras de modificador (testada)
  itens.ts          itens, materiais, lojas, coleta e textos de compra (testada)
  dados.ts          pedido de rolagem, modelos e como a rolagem aparece na mesa (testada)
  hooks.ts          ficha do usuário e tempo real
  atributos.ts      nomes e descrições dos 11 atributos
  regras/           cópia compilada do motor de regras (mod por andar, vida e mana)
  telas/            Login, Campanhas, Campanha, Ficha, Distribuicao, Mesa, PainelFicha, PainelProgressao, SeletorDeTermos, Biblioteca, EditorConteudo, EditorBase, PainelItens, Loja, Dados, Habilidades, Mochila, Combate
  estilo.css        tema (pedra, latão e verdete)
```

## Aviso

Este projeto foi escrito, mas não foi instalado nem executado (o ambiente de criação não tem acesso à internet). A lógica pura tem testes; as telas foram conferidas por leitura e por checagem de sintaxe. Se `npm run build` mostrar algum erro, me envie a mensagem.
