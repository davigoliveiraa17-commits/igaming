// Entrar e criar conta.
import { DEMO, api } from './api';
import { busy, clearErrors, click, get, on } from './dom';

let mode: 'entrar' | 'criar' = 'criar';
export const setMode = (m: typeof mode) => { mode = m; };

export function authPage(why = '') {
  const create = mode === 'criar';
  return `<section class="sheet door">
    <h1>${create ? 'Criar conta' : 'Entrar'}</h1>
    ${why ? `<p>${why}</p>` : ''}
    <form id="auth" class="stack" novalidate>
      <label class="field" for="login">E-mail ou telefone com DDD
        <span><input id="login" autocomplete="username" autocapitalize="off" spellcheck="false" maxlength="120" aria-describedby="error"></span></label>
      <label class="field" for="password">Senha
        <span><input id="password" type="password" autocomplete="${create ? 'new-password' : 'current-password'}" maxlength="128" aria-describedby="error${create ? ' rule' : ''}">
        <button type="button" class="peek" id="peek" aria-pressed="false">Mostrar</button></span></label>
      ${create ? `<p class="small" id="rule">Pelo menos 8 caracteres.</p>
      <label class="field" for="birth">Data de nascimento
        <span><input id="birth" type="date" autocomplete="bday" min="1900-01-01" aria-describedby="error"></span></label>
      <label class="check"><input id="adult" type="checkbox"> <span>Confirmo que tenho 18 anos ou mais.</span></label>` : ''}
      <p class="error" id="error" role="alert"></p>
      <button class="big" id="enter">${create ? 'Criar conta' : 'Entrar'}</button>
    </form>
    <button class="plain" id="swap">${create ? 'Já tenho conta' : 'Quero criar uma conta'}</button>
    ${DEMO ? '<p class="sim"><b>Demonstração.</b> A conta fica só neste aparelho. Use dados e senha inventados.</p>' : ''}
  </section>`;
}
export function bindAuth(render: () => void) {
  if (!document.getElementById('auth')) return;
  on('swap', () => { click(); mode = mode === 'criar' ? 'entrar' : 'criar'; render(); get('login').focus(); });
  on('peek', () => {
    const p = get<HTMLInputElement>('password'), show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    get('peek').textContent = show ? 'Esconder' : 'Mostrar';
    get('peek').setAttribute('aria-pressed', String(show));
  });
  get('auth').addEventListener('input', clearErrors);
  get('auth').addEventListener('submit', (e) => {
    e.preventDefault();
    click();
    const value = (id: string) => get<HTMLInputElement>(id).value;
    busy('enter', async () => {
      if (mode === 'criar') {
        if (!get<HTMLInputElement>('adult').checked) throw new Error('Confirme que você tem 18 anos ou mais.');
        await api('register', { login: value('login'), password: value('password'), birth: value('birth') });
      } else await api('login', { login: value('login'), password: value('password') });
      render();
      scrollTo(0, 0);
    });
  });
}
