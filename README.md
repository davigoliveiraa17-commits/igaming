# iGaming: jogos de habilidade

Plataforma web de jogos de habilidade para celular. Primeiro jogo: **Ladrilho**, um jogo de blocos.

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

- `src/engine.ts`: regras, peças e pontuação, sem tela. Pode rodar no servidor para refazer e conferir uma partida.
- `src/wallet.ts`: entradas, metas e prêmios, em centavos.
- `src/main.ts` e `src/style.css`: telas.

## Regras do projeto

- **Créditos fictícios.** Não há depósito nem saque. Dinheiro real depende de parecer jurídico.
- O jogador paga a entrada, escolhe a meta e recebe o prêmio se bater em 2 minutos. A casa paga o prêmio.
- As peças são sorteadas por um código criado antes da partida. O jogo não muda conforme a pessoa, o saldo ou o valor da entrada.
- As regras são iguais em todas as contas: não existe conta com jogo mais fácil.
- A meta e o prêmio aparecem antes da partida.

## O que ainda não existe

Contas de usuário, servidor e pagamento. O saldo fica só no navegador.
