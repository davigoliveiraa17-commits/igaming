import type { Mount } from '../catalog';
import { levelOf } from '../hash';
import { bindSoundButtons, sfx, soundButtons } from '../sound';
import { BONUS, CHARGE, HAND, MATCH_MS, SIZE, canPlace, fullLines, hasMove, newGame, play, replay, type Game, type Move, type Shape } from './engine';

const pieceHtml = (shape: Shape, px: number) => {
  const h = Math.max(...shape.cells.map((c) => c[0])) + 1, w = Math.max(...shape.cells.map((c) => c[1])) + 1;
  return `<span class="piece" style="grid-template:repeat(${h},${px}px)/repeat(${w},${px}px)">${shape.cells
    .map(([r, c]) => `<i class="tile t${shape.color}" style="grid-area:${r + 1}/${c + 1}"></i>`).join('')}</span>`;
};

export const mountBlocos: Mount = (host, { seed, goal, saved, say, onEnd }) => {
  const old = saved as { moves: Move[]; elapsed: number } | undefined;
  let game: Game = (old && replay(seed, old.moves)) || newGame(seed);
  const elapsed = old?.elapsed ?? 0;
  const since = performance.now();
  let selected: number | null = null;
  let cellPx = 40;
  let tick = 0;
  let over = false;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => Math.min(MATCH_MS, Math.floor(elapsed + performance.now() - since));
  const measure = () => { cellPx = document.querySelector('.cell')!.getBoundingClientRect().width + 3; };

  host.innerHTML = `
    <div class="row"><div class="stat">Nível ${levelOf(seed)}, meta ${goal}<b id="score">${game.score}</b></div>
      <button class="ghost" id="quit">Encerrar</button>
      <div class="stat" id="clock">Tempo<b id="time"></b></div></div>
    <div class="bar"><i id="bar"></i></div>
    <div class="charge" id="charge"><span id="chargeText"></span><div class="bar"><i id="chargeBar"></i></div></div>
    <div class="board" id="board" role="group" aria-label="Tabuleiro 8 por 8">${game.board.map((_, i) =>
      `<button class="cell" data-i="${i}" aria-label="Linha ${Math.floor(i / SIZE) + 1}, coluna ${(i % SIZE) + 1}"></button>`).join('')}</div>
    <div class="tray" id="tray">${[0, 1, 2].map((n) => `<button class="slot" data-n="${n}"></button>`).join('')}</div>${soundButtons()}`;
  bindSoundButtons();
  measure();
  addEventListener('resize', measure);
  document.querySelectorAll<HTMLElement>('.cell').forEach((c) => c.addEventListener('click', () => {
    if (selected !== null) tapPlace(Number(c.dataset.i));
  }));
  document.querySelectorAll<HTMLElement>('.slot').forEach(bindDrag);
  document.getElementById('quit')!.addEventListener('click', () => { // pede um segundo toque para não encerrar sem querer
    const b = document.getElementById('quit')!;
    if (b.dataset.sure) { finish(); return; }
    b.dataset.sure = '1';
    b.textContent = 'Encerrar mesmo?';
    setTimeout(() => { delete b.dataset.sure; b.textContent = 'Encerrar'; }, 2500);
  });
  paint();
  loop();

  function paint() {
    const g = game;
    document.querySelectorAll<HTMLElement>('.cell').forEach((c, i) => {
      c.className = `cell${g.board[i] ? ` tile t${g.board[i]}` : ''}`;
    });
    document.querySelectorAll<HTMLButtonElement>('.slot').forEach((b, n) => {
      const shape = g.hand[n];
      const fits = !!shape && g.board.some((_, i) => canPlace(g.board, shape, Math.floor(i / SIZE), i % SIZE));
      const id = shape ? `${g.round}` : '-'; // só redesenha a peça quando ela muda
      if (b.dataset.id !== id) { b.dataset.id = id; b.innerHTML = shape ? pieceHtml(shape, 19) : ''; }
      b.disabled = !shape;
      b.className = `slot${shape && !fits ? ' off' : ''}`;
      b.setAttribute('aria-pressed', String(selected === n));
      b.setAttribute('aria-label', shape ? `Peça ${n + 1}, ${shape.cells.length} casas${fits ? '' : ', não cabe agora'}` : 'Peça já usada');
    });
    document.getElementById('score')!.textContent = String(g.score);
    const left = g.bonus ? (g.bonus - 1) * HAND + g.hand.filter(Boolean).length : 0;
    host.classList.toggle('super', left > 0);
    document.getElementById('chargeText')!.textContent = left ? `Blocão! ${left === 1 ? 'Última peça' : `Mais ${left} peças`}` : `Blocão: ${g.charge} de ${CHARGE} linhas`;
    document.getElementById('chargeBar')!.style.transform = `scaleX(${left ? left / (BONUS * HAND) : g.charge / CHARGE})`;
  }

  function loop() {
    const left = MATCH_MS - now();
    const sec = Math.ceil(left / 1000);
    document.getElementById('time')!.textContent = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    document.getElementById('bar')!.style.transform = `scaleX(${left / MATCH_MS})`;
    document.getElementById('clock')!.classList.toggle('hurry', sec <= 15);
    if (left <= 0) finish(); else tick = requestAnimationFrame(loop);
  }

  function place(slot: number, row: number, col: number): boolean {
    const shape = game.hand[slot], color = shape?.color;
    const done = play(game, { slot, row, col, t: now() });
    if (!done) return false;
    const lines = done.cleared.length > 0;
    // Os pontos de linha são 10 × linhas²; o resto vem das casas e do combo.
    const lineCount = lines ? Math.round(Math.sqrt((done.gained - shape!.cells.length - Math.max(0, 5 * (done.game.streak - 1))) / 10)) : 0;
    const before = game.board, started = !game.bonus && done.game.bonus > 0;
    game = done.game;
    selected = null;
    paint();
    if (lines) { sfx.clear(lineCount, game.streak); navigator.vibrate?.(25); } else { sfx.drop(shape!.cells.length); navigator.vibrate?.(8); }
    for (const [r, c] of shape!.cells) {
      const el = document.querySelectorAll('.cell')[(row + r) * SIZE + col + c];
      if (el.classList.contains('tile')) { el.classList.add('land'); el.addEventListener('animationend', () => el.classList.remove('land'), { once: true }); }
    }
    if (lineCount > 1 || game.streak > 2) document.getElementById('board')!.animate?.(calm ? [] : [0, -5, 5, -3, 3, 0].map((x) => ({ translate: `${x}px 0` })), 260);
    // As casas limpas somem em sequência, partindo de onde a peça caiu.
    for (const i of done.cleared) {
      const cell = document.querySelectorAll<HTMLElement>('.cell')[i], fx = document.createElement('i');
      const dist = Math.abs(Math.floor(i / SIZE) - row) + Math.abs((i % SIZE) - col);
      fx.className = `fade tile t${before[i] || color}`;
      fx.style.animationDelay = `${dist * 22}ms`;
      fx.addEventListener('animationend', () => fx.remove());
      cell.append(fx);
    }
    const note = document.createElement('div');
    note.className = `gain${lines ? ' loud' : ''}`;
    note.textContent = `+${done.gained}`;
    const praise = [lineCount > 1 ? ['', '', 'Dupla!', 'Tripla!'][lineCount] ?? 'Incrível!' : '', game.streak > 1 ? `Combo ${game.streak}` : ''].filter(Boolean).join(' ');
    if (started) {
      sfx.dive(); navigator.vibrate?.([30, 40, 60]);
      const big = Object.assign(document.createElement('div'), { className: 'gain loud super-note', textContent: 'Blocão!' });
      big.addEventListener('animationend', () => big.remove());
      document.getElementById('board')!.append(big);
      say('Blocão: nove peças cheias seguidas.');
    } else if (before && game.bonus === 1 && game.hand.filter(Boolean).length === HAND) sfx.fading();
    if (praise) note.append(Object.assign(document.createElement('small'), { textContent: praise }));
    note.style.left = `${Math.min(80, Math.max(20, ((col + 1) / SIZE) * 100))}%`;
    note.style.top = `${Math.min(85, Math.max(12, ((row + 1) / SIZE) * 100))}%`;
    note.addEventListener('animationend', () => note.remove());
    document.getElementById('board')!.append(note);
    say(`${done.gained} pontos. Total ${done.game.score}.`);
    if (game.score >= goal || !hasMove(game)) finish();
    return true;
  }

  // Toque na peça e depois na casa: a casa recebe o primeiro bloco da peça.
  function tapPlace(i: number) {
    const shape = game.hand[selected!];
    if (!shape) return;
    const [r, c] = shape.cells[0];
    if (!place(selected!, Math.floor(i / SIZE) - r, (i % SIZE) - c)) say('A peça não cabe nessa casa.');
  }

  function bindDrag(slot: HTMLElement) {
    const n = Number(slot.dataset.n);
    let suppress = false;
    slot.addEventListener('click', () => {
      if (suppress) { suppress = false; return; }
      if (!game.hand[n]) return;
      selected = selected === n ? null : n;
      if (selected === null) sfx.back(); else sfx.pick();
      paint();
    });
    slot.addEventListener('pointerdown', (down) => {
      const shape = game.hand[n];
      if (!shape || down.button !== 0) return;
      suppress = false;
      slot.setPointerCapture(down.pointerId);
      const h = Math.max(...shape.cells.map((c) => c[0])) + 1, w = Math.max(...shape.cells.map((c) => c[1])) + 1;
      const lift = down.pointerType === 'mouse' ? 0 : 60; // o dedo não cobre a peça
      let ghost: HTMLElement | null = null;
      let target: [number, number] | null = null;
      const move = (e: PointerEvent) => {
        if (!ghost) {
          if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < 6) return;
          ghost = document.createElement('div');
          ghost.className = 'drag';
          sfx.pick();
          ghost.innerHTML = pieceHtml(shape, cellPx - 3);
          (ghost.firstElementChild as HTMLElement).style.gap = '3px';
          document.body.append(ghost);
          slot.classList.add('off');
        }
        const x = e.clientX - (w * cellPx) / 2, y = e.clientY - lift - (h * cellPx) / 2;
        ghost.style.transform = `translate(${x}px,${y}px)`;
        const first = document.querySelector('.cell')!.getBoundingClientRect();
        const row = Math.round((y - first.top) / cellPx), col = Math.round((x - first.left) / cellPx);
        const was = String(target);
        target = canPlace(game.board, shape, row, col) ? [row, col] : null;
        if (String(target) === was) return;
        if (target) sfx.hover();
        aim(shape, target);
      };
      const stop = (e: PointerEvent) => {
        slot.removeEventListener('pointermove', move);
        slot.removeEventListener('pointerup', stop);
        slot.removeEventListener('pointercancel', stop);
        if (!ghost) return;
        ghost.remove();
        suppress = true;
        setTimeout(() => { suppress = false; }, 0);
        if (over) return;
        if (e.type !== 'pointerup' || !target || !place(n, ...target)) { sfx.back(); paint(); }
      };
      slot.addEventListener('pointermove', move);
      slot.addEventListener('pointerup', stop);
      slot.addEventListener('pointercancel', stop);
    });
  }

  function aim(shape: Shape, target: [number, number] | null) {
    const cells = document.querySelectorAll('.cell');
    cells.forEach((c) => c.classList.remove('aim'));
    if (!target) return;
    const next = [...game.board];
    const mine = shape.cells.map(([r, c]) => (target[0] + r) * SIZE + target[1] + c);
    for (const i of mine) next[i] = shape.color;
    for (const i of [...mine, ...fullLines(next).flat()]) cells[i].classList.add('aim');
  }

  function finish() {
    if (over) return;
    stopAll();
    // A pontuação que vale é a refeita a partir das jogadas, como um servidor faria.
    onEnd(replay(seed, game.moves)?.score ?? 0);
  }
  function stopAll() {
    over = true;
    host.classList.remove('super');
    cancelAnimationFrame(tick);
    removeEventListener('resize', measure);
    document.querySelectorAll('.drag').forEach((d) => d.remove());
  }
  return { save: () => ({ moves: game.moves, elapsed: now() }), stop: stopAll };
};
