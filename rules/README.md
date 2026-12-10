# torre-rules

Motor de regras do RPG da Torre, em TypeScript puro (sem dependências de runtime).
Roda igual no servidor (autoridade) e no cliente (prévias). Cada módulo corresponde a uma seção da especificação (8.x).

| Módulo | Conteúdo |
| --- | --- |
| `core` | mod por andar, chance, crítico, vantagem, CD relativa e de efeito |
| `atributos` | rolagem `11#5d4dl1` e distribuição |
| `status` | vida, mana, esquiva, carga, deslocamento, iniciativa |
| `combate` | redução `R/(R+K)`, dano final, dano dividido, elementos, cobertura, alcance |
| `equipamentos` | dados e melhorias de armas, armadura por peças e por rank, slots |
| `termos` + `habilidades` | construtor por termos: validação, poder, dano, mana, classificação, marcas de contexto |
| `upgrades` | melhorias de habilidade (potência e eficiência), mínimos por força e recomendações |
| `ataque` | ataque básico: mão limpa (1d4 × FOR ÷ 10), atributo do teste e marcas de contexto |
| `requisitos` | requisitos informativos de classe |
| `modificadores` | buffs, debuffs e regras que alteram atributos, com prazo |
| `coleta` | coleta de matéria-prima por raridade e experiência no ofício |
| `rolagem` | fórmulas de dados (NdM, manter e descartar, explosão, rerrolagem, contagem de sucessos, contas, funções, repetição `N#` e `@variáveis`) e o teste d20 com a conta aberta |
| `regeneracao` | combate e fora de combate (hora a hora, Ferido) |
| `tempo` | relógio, modos de cena, visibilidade (o servidor decide o que o cliente vê) |
| `progressao` | marcas, nível, maestria, objetivos, especializações |
| `economia` | preços, venda, negociação, materiais por raridade |
| `desespero` | escala de monstros, instabilidade, morte, penalidades |

```bash
npm install
npm test      # compila e roda 62 testes (node:test)
```

Os números (tetos de tier, taxas, preços) são pontos de partida, para calibrar no simulador.
Próximo passo planejado: dados de conteúdo em JSON (listas base do andar 0) e o simulador de encontros.
