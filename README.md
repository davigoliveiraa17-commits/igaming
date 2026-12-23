# iGaming: jogos de habilidade

Plataforma web de jogos de habilidade para celular. Jogos: **Sopra, Boto** (atirar bolhas), **Cai, Pitanga** (torre que gira), **Deslize Polar** (pinguim no gelo), **Corre, Capivara** (corrida de três faixas) e **Ladrilho** (blocos).

## Rodar no VS Code

Precisa do Node 22 ou mais novo.

```
npm install
npm run dev     # abre o jogo; use o endereço "Network" para testar no celular
npm test        # testes das regras
npm run simular # estima quantas partidas batem cada meta
npm run build   # gera dist/index.html
```

## Como está organizado

- `src/boto/`, `src/pitanga/`, `src/pinguim/`, `src/corrida/` e `src/blocos/`: um jogo por pasta. `engine.ts` tem as regras, sem tela, e pode rodar no servidor para refazer e conferir uma partida; `ui.ts` tem a tela.
- `src/catalog.ts`: lista de jogos e metas.
- `src/wallet.ts`: entradas e prêmios, em centavos.
- `src/arcade.ts`: tela comum aos jogos de corrida, queda e bolhas (pausa, placar, efeitos).
- `src/ledger.ts`: extrato; o saldo é sempre a soma dos lançamentos.
- `src/sound.ts`: música e efeitos originais, gerados pelo navegador, sem arquivos de áudio.
- `src/main.ts` e `src/style.css`: páginas da plataforma (Início, Jogos, Depósito, Saque, Extrato).

## Regras do projeto

- **Créditos fictícios.** Depósito e saque são simulados. O saque tem o campo da chave Pix, mas a chave não é guardada nem enviada. Dinheiro real depende de parecer jurídico.
- O jogador paga a entrada, escolhe a meta e recebe o prêmio se bater em 2 minutos. A casa paga o prêmio.
- As peças e a pista são sorteadas por um código criado antes da partida. O jogo não muda conforme a pessoa, o saldo ou o histórico.
- O valor da entrada define o nível, em faixas fixas e iguais para todos (`LEVEL_MAX` em `src/wallet.ts`). O nível aparece antes de pagar, faz parte do código da partida e tem treino grátis igual. A dificuldade também sobe durante a partida.
- As regras são iguais em todas as contas: não existe conta com jogo mais fácil.
- Nome, personagens, arte e sons próprios: nada copiado de jogos existentes.
- Poderes têm regra fixa e igual para todos: mergulho no Cai, Pitanga (barra cheia), Blocão no Ladrilho (oito linhas) e cinco itens no Corre, Capivara, sempre na mesma ordem e distância. As metas foram recalibradas com eles.
- Só a meta batida é comemorada. Derrota não parece vitória, não há "quase ganhou" e nada pressiona a pessoa a jogar de novo.
- A meta e o prêmio aparecem antes da partida.

## O que ainda não existe

Contas de usuário, servidor e pagamento. O saldo fica só no navegador.
