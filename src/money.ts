// Depósito com QR Code e copia e cola, e saque para a chave cadastrada.
import { encode } from 'uqr';
import { account, api } from './api';
import { bindKeyFields, keyFields, saveKey } from './account';
import { busy, clearErrors, click, each, esc, fail, get, on, when } from './dom';
import { sfx } from './sound';
import type { Charge } from './types';
import { DEPOSITS, DEPOSIT_MIN, PIX, WITHDRAW_MIN, brl, parseBrl, plain } from './wallet';

export type Money = 'deposito' | 'saque';
let charge: Charge | null = null; // código aberto na tela
let notice = '', timer = 0, request = '';
const newRequest = () => [...crypto.getRandomValues(new Uint8Array(12))].map((n) => n.toString(16).padStart(2, '0')).join('');

const valueField = (label: string, value: string) => `<label class="field" for="value">${label}
  <span><i>R$</i><input id="value" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="0,00" value="${value}" aria-describedby="error"></span></label>`;
const line = (title: string, small: string, amount: number, action = '') =>
  `<li><span><b>${title}</b><small>${small}</small></span>${action}<strong>${brl(amount)}</strong></li>`;
const box = (title: string, list: string[], none: string) => `<section class="sheet"><h2>${title}</h2>${list.length ? `<ul class="rows">${list.join('')}</ul>` : `<p>${none}</p>`}</section>`;

function qr(code: string) {
  const { data, size } = encode(code, { border: 3 });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return `<svg class="qr" viewBox="0 0 ${size} ${size}" role="img" aria-label="QR Code de teste" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#0b1f4d"/></svg>`;
}

export function moneyPage(kind: Money) {
  const me = account.me!, note = notice ? `<p class="ok" role="status">${notice}</p>` : '';
  notice = '';
  if (kind === 'deposito') {
    const state = { pending: 'Aguardando pagamento', paid: 'Depósito confirmado', expired: 'Código vencido' };
    const past = me.charges.map((c) => line(state[c.status], when(c.at), c.amount, c.status === 'pending' && c.id !== charge?.id ? `<button class="plain" data-open="${c.id}">Ver código</button>` : ''));
    return `<div class="head"><h1>Depósito</h1></div>${note}
      <div class="split">${charge ? chargeCard(charge) : `<section class="sheet"><form id="form" class="stack" novalidate>
        <h2>Quanto você quer depositar?</h2>
        <div class="entries" role="group" aria-label="Valores prontos">${DEPOSITS.map((v) => `<button type="button" data-amount="${v}">${brl(v)}</button>`).join('')}</div>
        ${valueField('Outro valor', plain(DEPOSIT_MIN))}
        <p class="small">Depósito mínimo de ${brl(DEPOSIT_MIN)}.</p>
        <p class="error" id="error" role="alert"></p>
        <button class="big" id="confirm">Gerar código Pix</button>
        <p class="sim"><b>Pix de teste.</b> O código não pode ser pago e nada é cobrado.</p></form></section>`}
      ${box('Últimos depósitos', past, 'Nenhum depósito ainda.')}</div>`;
  }
  const have = me.balance, state = { processing: 'Saque em andamento', paid: 'Saque concluído', failed: 'Saque devolvido ao saldo' };
  return `<div class="head"><h1>Saque</h1></div>${note}
    <div class="split"><section class="sheet"><form id="form" class="stack" novalidate>
      <h2>Quanto você quer sacar?</h2>
      <div class="have"><span>Saldo disponível<b>${brl(have)}</b></span><button type="button" class="plain" id="all" ${have < WITHDRAW_MIN ? 'disabled' : ''}>Usar tudo</button></div>
      ${valueField('Valor do saque', '')}
      <p class="small">Saque mínimo de ${brl(WITHDRAW_MIN)}.${have < WITHDRAW_MIN ? ' Seu saldo está abaixo disso.' : ''}</p>
      ${me.key ? `<div class="have"><span>Vai para sua chave ${PIX[me.key.type].name}<b>${esc(me.key.mask)}</b></span><a class="link" href="#conta">Trocar</a></div>`
      : `${keyFields(false)}<p class="small">A chave fica salva na sua conta para os próximos saques.</p>`}
      <p class="error" id="error" role="alert"></p>
      <button class="big" id="confirm">Sacar</button>
      <p class="sim"><b>Saque de teste.</b> Nenhum dinheiro é enviado${me.key ? '.' : ', então prefira a chave de teste.'}</p></form></section>
    ${box('Últimos saques', me.payouts.map((p) => line(state[p.status], `${esc(p.mask)}, ${when(p.at)}`, p.amount)), 'Nenhum saque ainda.')}</div>`;
}
function chargeCard(c: Charge) {
  return `<section class="sheet pay" id="charge">
    <h2>Pague ${brl(c.amount)} com Pix</h2>
    <div class="qrbox">${qr(c.code)}<b>TESTE</b></div>
    <label class="field" for="code">Pix copia e cola
      <textarea id="code" readonly rows="5">${esc(c.code)}</textarea></label>
    <button class="big" id="copy">Copiar código</button>
    <p class="small">O código vence em <b id="left"></b>. O saldo entra assim que o pagamento for confirmado.</p>
    <p class="error" id="error" role="alert"></p>
    <div class="sim stack"><p><b>Pix de teste.</b> Nenhum banco consegue pagar este código. Use o botão para ver o que acontece quando o pagamento chega.</p>
      <button class="plain" id="simulate">Simular pagamento</button></div>
    <button class="link" id="other">Escolher outro valor</button></section>`;
}
async function copy(field: HTMLTextAreaElement) {
  try { await navigator.clipboard.writeText(field.value); return true; } catch { /* sem permissão: tenta do jeito antigo */ }
  field.focus(); field.select(); field.setSelectionRange(0, field.value.length);
  return document.execCommand('copy');
}

export function bindMoney(kind: Money, render: () => void) {
  clearInterval(timer);
  if (kind === 'deposito' && charge) { bindCharge(charge, render); }
  each('open', (b, id) => b.addEventListener('click', () => { click(); charge = account.me!.charges.find((c) => c.id === id) ?? null; render(); scrollTo(0, 0); }));
  if (kind === 'saque') followPayouts(render);
  const form = document.getElementById('form');
  if (!form) return;
  const out = kind === 'saque', value = get<HTMLInputElement>('value');
  request = newRequest(); // o mesmo saque reenviado não sai duas vezes
  const refresh = () => {
    const cents = parseBrl(value.value);
    clearErrors();
    get('confirm').textContent = out ? `Sacar${cents ? ` ${brl(cents)}` : ''}` : `Gerar código Pix${cents ? ` de ${brl(cents)}` : ''}`;
    each('amount', (b, v) => b.setAttribute('aria-pressed', String(Number(v) === cents)));
  };
  const put = (cents: number) => { click(); value.value = plain(cents); refresh(); };
  each('amount', (b, v) => b.addEventListener('click', () => put(Number(v))));
  on('all', () => put(account.me!.balance));
  value.addEventListener('input', refresh);
  bindKeyFields();
  form.addEventListener('submit', (e) => {
    e.preventDefault(); click();
    const cents = parseBrl(value.value);
    if (!cents) return fail(`Digite o valor que você quer ${out ? 'sacar' : 'depositar'}.`, value);
    if (!out && cents < DEPOSIT_MIN) return fail(`O depósito mínimo é de ${brl(DEPOSIT_MIN)}.`, value);
    if (out && cents < WITHDRAW_MIN) return fail(`O saque mínimo é de ${brl(WITHDRAW_MIN)}.`, value);
    if (out && cents > account.me!.balance) return fail(`Você tem ${brl(account.me!.balance)} disponíveis para sacar.`, value);
    busy('confirm', async () => {
      if (out) {
        if (!account.me!.key) await saveKey();
        await api('withdraw', { amount: cents, request });
        notice = `Saque de teste de ${brl(cents)} pedido. Nenhum dinheiro é enviado.`;
      } else charge = (await api<{ charge: Charge }>('deposit', { amount: cents })).charge;
      render();
      scrollTo(0, 0);
    });
  });
  refresh();
}
function bindCharge(c: Charge, render: () => void) {
  const here = () => !!document.getElementById('charge') && charge?.id === c.id;
  const update = (now: Charge) => {
    if (!here() || now.status === 'pending') return;
    clearInterval(timer);
    charge = null;
    if (now.status === 'paid') { notice = `Depósito de teste de ${brl(c.amount)} confirmado.`; sfx.power(); } else notice = 'O código venceu. Gere outro para continuar.';
    render();
    scrollTo(0, 0);
  };
  let beat = 0;
  const tick = () => {
    if (!here()) { clearInterval(timer); return; }
    const s = Math.max(0, Math.ceil((c.expires - Date.now()) / 1000));
    get('left').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    if (beat++ % 4 === 3 && !document.hidden) api<{ charge: Charge }>('charge', { id: c.id }).then((r) => update(r.charge), () => { /* tenta na próxima */ });
  };
  tick();
  timer = window.setInterval(tick, 1000);
  on('copy', async () => {
    click();
    const ok = await copy(get<HTMLTextAreaElement>('code'));
    get('copy').textContent = ok ? 'Código copiado' : 'Selecione o código e copie';
    setTimeout(() => { const b = document.getElementById('copy'); if (b) b.textContent = 'Copiar código'; }, 2500);
  });
  on('simulate', () => { click(); busy('simulate', async () => update((await api<{ charge: Charge }>('test-pay', { id: c.id })).charge)); });
  on('other', () => { click(); charge = null; render(); });
}
/** Atualiza a lista quando um saque em andamento termina, sem apagar o que a pessoa está digitando. */
function followPayouts(render: () => void) {
  if (!account.me!.payouts.some((p) => p.status === 'processing')) return;
  const page = document.getElementById('form');
  timer = window.setInterval(async () => {
    if (!page?.isConnected) { clearInterval(timer); return; }
    try { await api('me'); } catch { return; }
    if (!page.isConnected || !account.me || account.me.payouts.some((p) => p.status === 'processing')) return;
    clearInterval(timer);
    if (get<HTMLInputElement>('value').value || page.contains(document.activeElement)) return;
    render();
  }, 2000);
}
export const forgetCharge = () => { charge = null; };
