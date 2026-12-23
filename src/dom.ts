import { sfx, unlockSound } from './sound';

export const esc = (t: string) => t.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const get = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
export const on = (id: string, fn: () => void) => document.getElementById(id)?.addEventListener('click', fn);
export const each = (name: string, fn: (b: HTMLElement, v: string) => void) =>
  document.querySelectorAll<HTMLElement>(`[data-${name}]`).forEach((b) => fn(b, b.dataset[name]!));
export const click = () => { unlockSound(); sfx.tap(); };
export const when = (at: number) => new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Mostra o erro e leva a pessoa ao campo que precisa de correção. */
export function fail(text: string, field?: HTMLElement | null) {
  get('error').textContent = text;
  field?.setAttribute('aria-invalid', 'true');
  field?.focus();
}
export function clearErrors() {
  get('error').textContent = '';
  document.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
}
/** Trava o botão enquanto o servidor responde, para um toque duplo não enviar duas vezes. */
export async function busy(id: string, work: () => Promise<void>) {
  const b = get<HTMLButtonElement>(id);
  if (b.disabled) return;
  b.disabled = true;
  b.setAttribute('aria-busy', 'true');
  clearErrors();
  try { await work(); } catch (e) {
    if (document.getElementById('error')) fail(e instanceof Error ? e.message : String(e));
  } finally { b.disabled = false; b.removeAttribute('aria-busy'); }
}
