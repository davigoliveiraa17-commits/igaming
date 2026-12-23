# iGaming: jogos de habilidade

Plataforma web de jogos de habilidade para celular. Primeiro jogo: **Ladrilho**, um jogo de blocos.

## Rodar no VS Code

Precisa do Node 22 ou mais novo.

```
npm install
npm run dev     # abre o jogo; use o endereço "Network" para testar no celular
npm test        # testes das regras
npm run build   # gera dist/index.html
```

## Como está organizado

- `src/engine.ts`: regras, peças e pontuação, sem tela. Pode rodar no servidor para refazer e conferir uma partida.
- `src/wallet.ts`: entradas, taxa e prêmio, em centavos.
- `src/main.ts` e `src/style.css`: telas.

## Regras do projeto

- **Créditos fictícios.** Não há depósito nem saque. Dinheiro real depende de parecer jurídico.
- Quem compete recebe as mesmas peças, na mesma ordem.
- As regras são iguais em todas as contas: não existe conta com jogo mais fácil.
- O prêmio e a taxa aparecem antes da partida.

## O que ainda não existe

Contas de usuário, servidor, duelo entre dois celulares e pagamento. O saldo fica só no navegador.
