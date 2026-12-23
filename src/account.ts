// Conta: nível, chave Pix para receber e sair.
import { DEMO, account, api } from './api';
import { busy, clearErrors, click, each, esc, get, on } from './dom';
import { DAILY_POINTS, POINTS, RANKS, rankOf } from './rank';
import { PIX, type PixType } from './wallet';

let pixType: PixType = 'cpf', editing = false;
export const badge = (id: string) => `<svg class="medal ${id}" viewBox="0 0 48 48" aria-hidden="true"><path class="rim" d="M24 3 41 12.500v23L24 45 7 35.500v-23Z"/><path class="face" d="M24 9.500 35.500 16v16L24 38.500 12.500 32V16Z"/><path class="star" d="m24 15 2.700 5.600 6.100.8-4.500 4.300 1.100 6.100-5.400-3-5.400 3 1.100-6.100-4.500-4.300 6.100-.8Z"/></svg>`;

/** Campos da chave, usados na conta e no primeiro saque. */
export const keyFields = (password: boolean) => `<h3>Tipo de chave Pix</h3>
  <div class="entries keys" role="group" aria-label="Tipo de chave Pix">${Object.entries(PIX).map(([id, k]) => `<button type="button" data-pix="${id}">${k.name}</button>`).join('')}</div>
  <label class="field" for="key">Sua chave
    <span><input id="key" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="80" aria-describedby="error"></span></label>
  <button type="button" class="link" id="test">Preencher com uma chave de teste</button>
  ${password ? `<label class="field" for="again">Sua senha, para confirmar a troca
    <span><input id="again" type="password" autocomplete="current-password" maxlength="128" aria-describedby="error"></span></label>` : ''}`;
export function bindKeyFields() {
  const key = document.getElementById('key') as HTMLInputElement | null;
  if (!key) return;
  const refresh = () => {
    each('pix', (b, v) => b.setAttribute('aria-pressed', String(v === pixType)));
    key.inputMode = PIX[pixType].mode; key.placeholder = PIX[pixType].test;
  };
  each('pix', (b, v) => b.addEventListener('click', () => { click(); clearErrors(); if (v !== pixType) key.value = ''; pixType = v as PixType; refresh(); }));
  on('test', () => { click(); clearErrors(); key.value = PIX[pixType].test; });
  key.addEventListener('input', clearErrors);
  refresh();
}
export async function saveKey() {
  const key = get<HTMLInputElement>('key'), again = document.getElementById('again') as HTMLInputElement | null;
  if (!PIX[pixType].ok(key.value.trim())) { key.setAttribute('aria-invalid', 'true'); throw new Error(PIX[pixType].help); }
  await api('pix-key', { type: pixType, key: key.value, password: again?.value });
}

export function rankCard() {
  const me = account.me!, r = rankOf(me.points);
  return `<div class="rank">${badge(r.id)}<div><b>Nível ${r.name}</b>
      <span>${me.points} pontos${r.next ? `, faltam ${r.next.from - me.points} para ${r.next.name}` : ''}</span>
      <div class="bar" role="img" aria-label="${Math.floor(r.progress * 100)}% do caminho até o próximo nível"><i style="transform:scaleX(${r.progress})"></i></div></div></div>`;
}
export function accountPage() {
  const me = account.me!, now = rankOf(me.points);
  return `<div class="head"><h1>Conta</h1></div>
    <div class="split"><section class="sheet">
      <h2>Seu nível</h2>${rankCard()}
      <ol class="ladder">${RANKS.map((r) => `<li${r.id === now.id ? ' aria-current="true"' : ''}>${badge(r.id)}<b>${r.name}</b><small>${r.from} pontos</small></li>`).join('')}</ol>
      <p class="small">Bater uma meta vale ${POINTS[0]}, ${POINTS[1]} ou ${POINTS[2]} pontos, da mais fácil à mais difícil. O treino grátis vale o mesmo que o jogo pago. O limite é de ${DAILY_POINTS} pontos por dia, e hoje você fez ${me.pointsToday}.</p>
    </section>
    <div class="stack"><section class="sheet">
      <h2>Como você quer receber</h2>
      ${me.key && !editing ? `<div class="have"><span>${PIX[me.key.type].name}<b>${esc(me.key.mask)}</b></span><button class="plain" id="change">Trocar chave</button></div>
        <p class="small">Seus saques vão para esta chave.</p><p class="error" id="error" role="alert"></p>`
      : `<form id="keyform" class="stack" novalidate><p>Cadastre a chave Pix que vai receber seus saques.</p>${keyFields(!!me.key)}
        <p class="error" id="error" role="alert"></p>
        <button class="big" id="save">Salvar chave</button>${me.key ? '<button type="button" class="plain" id="cancel">Cancelar</button>' : ''}</form>
        <p class="sim"><b>Fase de testes.</b> Nenhum dinheiro é enviado, então prefira a chave de teste.${DEMO ? '' : ' A chave fica guardada cifrada.'}</p>`}
    </section>
    <section class="sheet"><h2>Seu acesso</h2><p>${esc(me.login)}</p><button class="plain" id="leave">Sair da conta</button></section></div></div>`;
}
export function bindAccount(render: () => void) {
  bindKeyFields();
  const edit = (to: boolean) => () => { click(); editing = to; render(); };
  on('change', edit(true));
  on('cancel', edit(false));
  document.getElementById('keyform')?.addEventListener('submit', (e) => {
    e.preventDefault(); click();
    busy('save', async () => { await saveKey(); editing = false; render(); });
  });
  on('leave', () => { click(); busy('leave', async () => { await api('logout'); editing = false; location.hash = '#inicio'; render(); }); });
}
