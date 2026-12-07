const $ = id => document.getElementById(id);
const storageKey = 'sudeshop-v1';
const initial = { version: 1, rounds: [[]], pending: [] };
const sum = round => round.reduce((total, entry) => total + entry.quantity, 0);
const current = () => state.rounds.at(-1);

function valid(data) {
  const shortText = (value, max) => typeof value === 'string' && value.length <= max;
  return data?.version === 1 && Array.isArray(data.rounds) && data.rounds.length > 0 &&
    data.rounds.every((round, index) => Array.isArray(round) &&
      round.length <= 100 && round.every(entry => entry && Number.isInteger(entry.quantity) &&
        entry.quantity >= 1 && entry.quantity <= 100 && shortText(entry.note, 200) &&
        Number.isFinite(Date.parse(entry.date))) &&
      (index === data.rounds.length - 1 ? sum(round) <= 100 : sum(round) === 100)) &&
    Array.isArray(data.pending) && data.pending.every(name => shortText(name, 120) && name.trim());
}

let state = structuredClone(initial);
let readError = false;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    const data = JSON.parse(saved);
    if (!valid(data)) throw new Error('Invalid local data');
    state = data;
  }
} catch {
  readError = true;
}
const undoHistory = [];
let dropTimer;
let timer;
const body = $('dialog-body');
const mascot = $('mascot');
const cabinet = $('cabinet');
const perch = $('perch');
const dropScene = $('drop-scene');
const openings = [
  [2.1,7,18,46],[22.0,7,17.6,46],[42.0,7,17.6,46],[61.7,7,18,46],[81.5,7,17.4,46],
  [2.1,55.5,18,40],[22.0,55.5,17.6,40],[42.0,55.5,17.6,40],[61.7,55.5,18,40],[81.5,55.5,17.4,40],
];
const compartments = openings.map(([left, top, width, height], index) => {
  const panel = document.createElement('div');
  panel.className = 'empty';
  for (const [key, value] of Object.entries({left, top, width, height})) {
    panel.style.setProperty('--' + key, value + '%');
  }
  cabinet.append(panel);
  return { panel, index };
});
const cells = Array.from({ length: 100 }, () => {
  const cell = document.createElement('span');
  cell.className = 'cell';
  $('grid').append(cell);
  return cell;
});

function offset(index) {
  const [left, top, width, height] = openings[index];
  const x = cabinet.offsetWidth * (left + width / 2) / 100;
  const y = cabinet.offsetTop + cabinet.offsetHeight * (top + height * .6) / 100;
  return [x - perch.offsetLeft - mascot.offsetLeft - mascot.offsetWidth / 2, y - perch.offsetTop - mascot.offsetTop - mascot.offsetHeight / 2];
}
function sleepPosition() {
  const [x, y] = offset(9);
  mascot.style.setProperty('--dx', x + 'px');
  mascot.style.setProperty('--dy', y + 'px');
}
function render() {
  const count = sum(current());
  $('round').textContent = '第 ' + state.rounds.length + ' 輪';
  $('count').textContent = count + ' / 100';
  $('progress').value = count;
  $('total').textContent = '累計送走 ' + state.rounds.reduce((total, round) => total + sum(round), 0) + ' 樣';
  $('pending-count').textContent = state.pending.length || '';
  $('next').hidden = count < 100;
  $('actions').hidden = count === 100;
  $('undo').hidden = !undoHistory.length && !current().length;
  for (const [index, cell] of cells.entries()) cell.classList.toggle('marked', index < count);
  for (const {panel, index} of compartments) {
    panel.hidden = index >= Math.floor(count / 10);
  }
  mascot.classList.toggle('sleeping', count === 100);
  sleepPosition();
}
function announce(message) {
  clearTimeout(timer);
  $('status').textContent = message;
  if (message === '今天又減了一點') {
    timer = setTimeout(() => { $('status').textContent = ''; }, 3500);
  }
}
function save(next, canUndo = false, restoring = false) {
  try {
    if (readError && !restoring) throw new Error('Existing records unreadable');
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    const message = '無法儲存。請檢查瀏覽器的儲存設定，或由備份還原。';
    announce(message);
    if ($('dialog').open) {
      let error = body.querySelector('[role="alert"]');
      if (!error) {
        error = document.createElement('p');
        error.setAttribute('role', 'alert');
        body.append(error);
      }
      error.textContent = message;
    }
    return false;
  }
  readError = false;
  stopDrop();
  if (restoring) undoHistory.length = 0;
  if (canUndo) undoHistory.push(state);
  state = next;
  render();
  return true;
}
function stopDrop() {
  clearTimeout(dropTimer);
  dropScene.hidden = true;
  perch.parentElement.classList.remove('working');
}
function playDrop() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopDrop();
  // Flush the hidden state so a quick second stamp restarts the animation.
  void dropScene.offsetWidth;
  dropScene.hidden = false;
  perch.parentElement.classList.add('working');
  dropTimer = setTimeout(stopDrop, 1250);
}
function stamp(quantity, note = '', pendingIndex) {
  const before = sum(current());
  if (!Number.isInteger(quantity) || quantity < 1 || before + quantity > 100) return false;
  const next = structuredClone(state);
  next.rounds.at(-1).push({quantity, note, date:new Date().toISOString()});
  if (pendingIndex !== undefined) next.pending.splice(pendingIndex, 1);
  if (!save(next, true)) return false;
  const after = before + quantity;
  announce(after === 100 ? '今天又減了一點 · 百格完成！' : '今天又減了一點');
  playDrop();
  return true;
}
function open(title, template) {
  $('dialog-title').textContent = title;
  body.replaceChildren();
  if (template) body.append($(template).content.cloneNode(true));
  $('dialog').showModal();
}

$('stamp').onclick = () => stamp(1);
$('undo').onclick = () => {
  if (undoHistory.length) {
    const snapshot = undoHistory.pop();
    if (!save(snapshot)) {
      undoHistory.push(snapshot);
      return;
    }
  } else {
    if (!current().length) return;
    const next = structuredClone(state);
    next.rounds.at(-1).pop();
    if (!save(next)) return;
  }
  announce('已復原');
};
$('next').onclick = () => {
  if (sum(current()) === 100 && save({...state, rounds:[...state.rounds, []]}, true)) announce('新的一輪開始了');
};
$('close').onclick = () => $('dialog').close();
$('batch').onclick = () => {
  open('一次蓋多格', 'batch-template');
  const form = body.querySelector('form');
  const remaining = 100 - sum(current());
  form.elements.quantity.max = remaining;
  form.elements.quantity.value = Math.min(5, remaining);
  body.querySelector('[data-remaining]').textContent = '這張清單還有 ' + remaining + ' 格。';
  form.onsubmit = event => {
    event.preventDefault();
    if (stamp(form.elements.quantity.valueAsNumber, form.elements.note.value.trim())) $('dialog').close();
  };
};

function renderPending() {
  const list = body.querySelector('ul');
  list.replaceChildren();
  state.pending.forEach((name, index) => {
    const li = document.createElement('li');
    const label = document.createElement('span');
    const done = document.createElement('button');
    const remove = document.createElement('button');
    label.textContent = name;
    done.textContent = '送走了';
    done.disabled = sum(current()) === 100;
    if (done.disabled) done.title = '請先開啟下一張清單';
    remove.textContent = '移除';
    remove.className = 'quiet';
    done.onclick = () => { if (stamp(1, name, index)) $('dialog').close(); };
    remove.onclick = () => {
      if (save({...state,pending:state.pending.filter((_, i) => i !== index)}, true)) renderPending();
    };
    li.append(label, done, remove);
    list.append(li);
  });
}
$('pending').onclick = () => {
  open('待送走', 'pending-template');
  const form = body.querySelector('form');
  form.onsubmit = event => {
    event.preventDefault();
    const item = form.elements.item.value.trim();
    if (item && save({...state,pending:[...state.pending,item]}, true)) {
      form.reset();
      renderPending();
    }
  };
  if (sum(current()) === 100) {
    const message = document.createElement('p');
    message.textContent = '這輪已蓋滿，開下一張清單後就能繼續蓋章。';
    form.before(message);
  }
  renderPending();
};
$('history').onclick = () => {
  open('歷史清單');
  for (const [index, round] of [...state.rounds.entries()].reverse()) {
    const details = document.createElement('details');
    details.className = 'history-entry';
    const summary = document.createElement('summary');
    summary.textContent = '第 ' + (index + 1) + ' 輪 · ' + sum(round) + ' / 100';
    details.append(summary);
    const archive = document.createElement('div');
    archive.className = 'grid';
    archive.setAttribute('aria-hidden', 'true');
    for (let i = 0, count = sum(round); i < 100; i++) {
      const cell = document.createElement('span');
      cell.className = i < count ? 'cell marked' : 'cell';
      archive.append(cell);
    }
    details.append(archive);
    for (const entry of [...round].reverse()) {
      const row = document.createElement('p');
      const date = new Date(entry.date).toLocaleDateString('zh-TW');
      row.textContent = date + ' · ' + entry.quantity + ' 樣' + (entry.note ? ' · ' + entry.note : '');
      details.append(row);
    }
    body.append(details);
  }
};
$('backup').onclick = () => {
  open('備份與還原', 'backup-template');
  const message = body.querySelector('[role="status"]');
  body.querySelector('[data-export]').onclick = () => {
    if (readError) {
      message.textContent = '目前無法讀取裝置上的紀錄。';
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], {type:'application/json'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = '捨得商店備份-' + new Date().toLocaleDateString('sv-SE') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  body.querySelector('input').onchange = async event => {
    const input = event.target;
    const file = input.files[0];
    if (!file) return;
    input.value = '';
    try {
      const backup = JSON.parse(await file.text());
      if (!valid(backup)) throw new Error('Invalid backup');
      if (!window.confirm('用這份備份取代這台裝置的紀錄？')) return;
      if (save(backup, false, true)) {
        message.textContent = '備份已還原。';
        announce('備份已還原');
      }
    } catch {
      message.textContent = '無法讀取這份捨得商店備份。';
    }
  };
};
window.addEventListener('resize', sleepPosition);
render();
if (readError) announce('無法讀取本機紀錄，可以從備份還原。');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
