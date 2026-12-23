# iGaming: jogos de habilidade

Plataforma web de jogos de habilidade para celular. Jogos: **Sopra, Boto** (atirar bolhas), **Cai, Pitanga** (torre que gira), **Deslize Polar** (pinguim no gelo), **Corre, Capivara** (corrida de três faixas) e **Ladrilho** (blocos).

## Rodar no VS Code

Precisa do Node 22.18 ou mais novo.

```
npm install
npm run dev     # abre a plataforma com o servidor junto; use o endereço "Network" para testar no celular
npm test        # testes das regras e do servidor
npm run simular # estima quantas partidas batem cada meta
npm run build   # gera dist/
npm start       # servidor com as páginas de dist/, na porta 3000
npm run demo    # gera dist-demo/index.html, que roda sozinho no navegador, sem servidor
```

## Como está organizado

- `src/boto/`, `src/pitanga/`, `src/pinguim/`, `src/corrida/` e `src/blocos/`: um jogo por pasta. `engine.ts` tem as regras, sem tela, e pode rodar no servidor para refazer e conferir uma partida; `ui.ts` tem a tela.
- `src/catalog.ts`: lista de jogos e metas.
- `src/wallet.ts`: entradas e prêmios, em centavos.
- `src/arcade.ts`: tela comum aos jogos de corrida, queda e bolhas (pausa, placar, efeitos).
- `src/sound.ts`: música e efeitos originais, gerados pelo navegador, sem arquivos de áudio.
- `src/main.ts` e `src/style.css`: páginas da plataforma. `src/auth.ts` (entrar e criar conta), `src/money.ts` (depósito e saque) e `src/account.ts` (conta, nível e chave Pix).
- `src/rank.ts`: níveis de usuário e pontos.
- `server/app.ts`: regras de conta, saldo, Pix, partidas e níveis. `server/referee.ts` refaz as partidas. `server/pix.ts` fala com o provedor de Pix. `server/sqlite.ts` é o banco e `server/vault.ts` cuida de senhas e cifras.
- `src/demo.ts`: roda as regras de `server/` dentro do navegador, só para a demonstração.

## Regras do projeto

- **Sem dinheiro de verdade.** O Pix é de teste: o código tem uma chave que não existe e nenhum banco consegue pagar. O servidor não liga com outro provedor. Dinheiro real depende de parecer jurídico por escrito.
- Só joga quem tem conta, inclusive no treino. A conta pede 18 anos ou mais, por declaração.
- O servidor decide saldo e resultado. Ele cobra a entrada, sorteia o código da partida e, no fim, refaz a partida com as jogadas. O placar do navegador não é usado.
- O saldo é sempre a soma dos lançamentos. Depósito só entra com aviso assinado do provedor, uma única vez.
- Nível de usuário (bronze, prata, ouro, diamante) vem de metas batidas. Treino e jogo pago valem o mesmo, com teto de pontos por dia. Depósito, aposta e perda não contam.
- O jogador paga a entrada, escolhe a meta e recebe o prêmio se bater em 2 minutos. A casa paga o prêmio.
- As peças e a pista são sorteadas por um código criado antes da partida. O jogo não muda conforme a pessoa, o saldo ou o histórico.
- O valor da entrada define o nível, em faixas fixas e iguais para todos (`LEVEL_MAX` em `src/wallet.ts`). O nível aparece antes de pagar, faz parte do código da partida e tem treino grátis igual. A dificuldade também sobe durante a partida.
- As regras são iguais em todas as contas: não existe conta com jogo mais fácil.
- Nome, personagens, arte e sons próprios: nada copiado de jogos existentes.
- Poderes têm regra fixa e igual para todos: mergulho no Cai, Pitanga (barra cheia), Blocão no Ladrilho (oito linhas) e cinco itens no Corre, Capivara, sempre na mesma ordem e distância. As metas foram recalibradas com eles.
- Só a meta batida é comemorada. Derrota não parece vitória, não há "quase ganhou" e nada pressiona a pessoa a jogar de novo.
- A meta e o prêmio aparecem antes da partida.

## Servidor

| Variável | Para quê |
| --- | --- |
| `SEGREDO` | 64 caracteres hexadecimais. Obrigatório com `NODE_ENV=production`. Protege chaves Pix e logins; se for perdido, esses dados não abrem mais. |
| `PASTA_DADOS` | Onde fica o banco. Padrão: `data/`, que não vai para o GitHub. |
| `PORT` | Porta. Padrão: 3000. |

Com `NODE_ENV=production`, o login só funciona em HTTPS.

Para ligar um provedor de Pix no futuro, escreva em `server/pix.ts` um `PixProvider` com três funções (`charge`, `payout` e `receive`) e use-o em `server/app.ts`. O provedor avisa em `POST /webhooks/pix`.

## O que ainda não existe

- Código de confirmação por SMS ou e-mail e recuperação de senha. Precisam de um serviço de envio.
- Conferência de identidade e idade por documento, e de que a chave Pix é da própria pessoa.
- Proteção contra robôs. O servidor garante que a partida segue as regras, não que foi uma pessoa que jogou.
- Limite de tentativas atrás de proxy: hoje conta pelo endereço da conexão e fica só na memória.
- Limites de depósito e pausa por escolha da pessoa, exclusão da conta e hospedagem.
