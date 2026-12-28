import { byId } from '../core/dom.js';
import { formatNumber } from '../core/format.js';
import { board, clearBoard, keeps, latest } from '../scoring/leaderboard.js';
import { rankName, rankOf } from '../scoring/ranks.js';
let sureT = 0;
function drawBoard() {
  byId('runs').replaceChildren(
    ...board.map((r, i) => {
      const li = document.createElement('li'),
        cell = (cls, t) => {
          const e = document.createElement('span');
          e.className = cls;
          e.textContent = t;
          li.append(e);
        };
      if (r === latest) li.className = 'new';
      cell('pos', i + 1);
      cell('who', r.c);
      cell('rk', rankName(rankOf(r.s)));
      cell('pts', formatNumber(r.s));
      return li;
    }),
  );
  byId('none').hidden = board.length > 0;
  byId('wipe').hidden = !board.length;
  byId('wipe').textContent = 'Clear';
  clearTimeout(sureT);
  byId('kept').textContent = keeps
    ? 'Saved in this browser, on this device only.'
    : 'This browser won’t keep scores after you close the page.';
}
export function showBoard(on) {
  byId('title').classList.toggle('entry', on || !byId('form').hidden);
  byId('board').hidden = !on;
  if (on) {
    byId('choices').hidden = true;
    byId('form').hidden = true;
    drawBoard();
    byId('board').querySelector('ol').scrollTop = 0;
  } else if (byId('form').hidden) byId('choices').hidden = false;
}
export function topLine() {
  byId('best').hidden = !board.length;
  if (board.length) byId('best').textContent = `Top score ${formatNumber(board[0].s)}, ${board[0].c}`;
}
byId('scores').onclick = () => {
  showBoard(true);
  byId('done2').focus({ preventScroll: true, focusVisible: false });
};
byId('done2').onclick = () => {
  showBoard(false);
  topLine();
  byId('scores').focus({ preventScroll: true, focusVisible: false });
};
byId('wipe').onclick = () => {
  if (byId('wipe').textContent === 'Clear') {
    byId('wipe').textContent = 'Clear all scores?';
    sureT = setTimeout(() => (byId('wipe').textContent = 'Clear'), 3500);
    return;
  }
  clearBoard();
  drawBoard();
  byId('done2').focus({ preventScroll: true, focusVisible: false });
};
