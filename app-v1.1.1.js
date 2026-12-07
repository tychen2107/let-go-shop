const $ = id => document.getElementById(id);
const storageKey = 'sudeshop-v1';
const goalIsValid = goal => Number.isInteger(goal) && goal >= 10 && goal <= 100 && goal % 10 === 0;
const newRound = (goal = 100) => ({goal, endedEarly: false, entries: []});
const initial = { version: 2, rounds: [newRound()], pending: [] };
const sum = round => round.entries.reduce((total, entry) => total + entry.quantity, 0);
const current = () => state.rounds.at(-1);
const isClosed = round => round.endedEarly || sum(round) === round.goal;
function migrate(data) {
  if (data?.version !== 1 || !Array.isArray(data.rounds)) return data;
  if (!data.rounds.every(Array.isArray)) return null;
  return {...data, version: 2, rounds: data.rounds.map(entries => ({...newRound(), entries}))};
}

function valid(data) {
  const shortText = (value, max) => typeof value === 'string' && value.length <= max;
  return data?.version === 2 && Array.isArray(data.rounds) && data.rounds.length > 0 &&
    data.rounds.every((round, index) => {
      if (!round || !goalIsValid(round.goal) || typeof round.endedEarly !== 'boolean' ||
        !Array.isArray(round.entries) || round.entries.length > round.goal ||
        !round.entries.every(entry => entry && Number.isInteger(entry.quantity) &&
          entry.quantity >= 1 && entry.quantity <= round.goal && shortText(entry.note, 200) &&
          typeof entry.date === 'string' && Number.isFinite(Date.parse(entry.date)) &&
          (entry.cellNotes === undefined || (Array.isArray(entry.cellNotes) &&
            entry.cellNotes.length <= entry.quantity && entry.cellNotes.every(note => shortText(note, 200)))))) return false;
      const count = sum(round);
      return count <= round.goal && (!round.endedEarly || (count > 0 && count < round.goal)) &&
        (index === data.rounds.length - 1 || isClosed(round));
    }) &&
    Array.isArray(data.pending) && data.pending.every(name => shortText(name, 120) && name.trim());
}

let state = structuredClone(initial);
let readError = false;
try {
  const saved = localStorage.getItem(storageKey);
  if (saved) {
    const data = migrate(JSON.parse(saved));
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
const cabinet = $('cabinet');
const scene = $('perch').parentElement;
const celebration = $('celebration');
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
const cells = Array.from({ length: 100 }, (_, index) => {
  const cell = document.createElement('button');
  cell.type = 'button';
  cell.onclick = () => editCellNote(index);
  cell.className = 'cell';
  $('grid').append(cell);
  return cell;
});

function entrySlots(round) {
  return round.entries.flatMap((entry, entryIndex) =>
    Array.from({length: entry.quantity}, (_, slot) => ({
      entryIndex,
      slot,
      note: entry.quantity === 1 ? entry.note : entry.cellNotes?.[slot] || '',
    })));
}

function updateCellNote(index, text) {
  const reference = entrySlots(current())[index];
  if (!reference || typeof text !== 'string' || text.length > 200) return false;
  const value = text.trim();
  if (value === reference.note) return true;
  const next = structuredClone(state);
  const entry = next.rounds.at(-1).entries[reference.entryIndex];
  if (entry.quantity === 1) {
    entry.note = value;
  } else {
    entry.cellNotes ??= Array(entry.quantity).fill('');
    while (entry.cellNotes.length < entry.quantity) entry.cellNotes.push('');
    entry.cellNotes[reference.slot] = value;
  }
  return save(next, true);
}

function editCellNote(index) {
  const reference = entrySlots(current())[index];
  if (!reference) return;
  const entry = current().entries[reference.entryIndex];
  open('第 ' + (index + 1) + ' 格', 'note-template');
  const form = body.querySelector('form');
  form.elements.note.value = reference.note;
  const batchNote = body.querySelector('[data-batch-note]');
  if (entry.quantity > 1 && entry.note) {
    batchNote.textContent = '這批備註 · ' + entry.note;
    batchNote.hidden = false;
  }
  form.onsubmit = event => {
    event.preventDefault();
    if (updateCellNote(index, form.elements.note.value)) {
      $('dialog').close();
      announce('備註已儲存');
    }
  };
}

function clearedSlots(count) {
  return count === 0 ? 0 : (count - 1) % openings.length + 1;
}

function render() {
  const round = current();
  const count = sum(round);
  const closed = isClosed(round);
  const reachedGoal = count === round.goal;
  const cabinetNumber = Math.max(1, Math.ceil(count / openings.length));
  const cabinetTotal = round.goal / openings.length;
  $('round').textContent = '第 ' + state.rounds.length + ' 輪' +
    (cabinetTotal > 1 ? ' · 木櫃 ' + cabinetNumber + '/' + cabinetTotal : '');
  $('count').textContent = count + ' / ' + round.goal + (round.endedEarly ? ' · 已結束' : '');
  $('progress').max = round.goal;
  $('progress').value = count;
  $('total').textContent = '累計送走 ' + state.rounds.reduce((total, round) => total + sum(round), 0) + ' 樣';
  $('pending-count').textContent = state.pending.length || '';
  $('next').hidden = !closed;
  $('actions').hidden = closed;
  $('round-settings').hidden = closed;
  $('round-settings').textContent = count ? '結束這一輪' : '設定本輪格數';
  $('undo').hidden = !undoHistory.length && !round.entries.length;
  const slots = entrySlots(round);
  for (const [index, cell] of cells.entries()) {
    const slot = slots[index];
    cell.hidden = index >= round.goal;
    cell.disabled = !slot;
    cell.setAttribute('aria-label', '第 ' + (index + 1) + ' 格' +
      (slot ? (slot.note ? '，修改備註' : '，新增備註') : '，尚未蓋章'));
    cell.classList.toggle('marked', Boolean(slot));
    cell.classList.toggle('has-note', Boolean(slot?.note));
  }
  const cleared = clearedSlots(count);
  for (const {panel, index} of compartments) {
    panel.hidden = index >= cleared;
  }
  scene.classList.toggle('complete', reachedGoal);
  celebration.hidden = !reachedGoal;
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
  scene.classList.remove('working');
}
function playDrop(count) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  stopDrop();
  const [left, top, width, height] = openings[clearedSlots(count) - 1];
  const center = left + width / 2;
  dropScene.style.setProperty('--person-x', Math.min(89, center) + '%');
  dropScene.style.setProperty('--box-x', Math.min(95, center + 7) + '%');
  dropScene.style.setProperty('--floor-y', top + height + '%');
  // Flush the hidden state so a quick second stamp restarts the animation.
  void dropScene.offsetWidth;
  dropScene.hidden = false;
  scene.classList.add('working');
  dropTimer = setTimeout(stopDrop, 1250);
}
function stamp(quantity, note = '', pendingIndex) {
  const before = sum(current());
  if (isClosed(current()) || !Number.isInteger(quantity) || quantity < 1 || before + quantity > current().goal) return false;
  const next = structuredClone(state);
  next.rounds.at(-1).entries.push({quantity, note, date:new Date().toISOString()});
  if (pendingIndex !== undefined) next.pending.splice(pendingIndex, 1);
  if (!save(next, true)) return false;
  const after = before + quantity;
  announce(after === current().goal ? '今天又減了一點 · 本輪目標完成！' : '今天又減了一點');
  playDrop(after);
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
    if (!current().entries.length) return;
    const next = structuredClone(state);
    const round = next.rounds.at(-1);
    if (round.endedEarly) round.endedEarly = false;
    else round.entries.pop();
    if (!save(next)) return;
  }
  announce('已復原');
};
function setGoal(startNew) {
  const round = current();
  if (startNew ? !isClosed(round) : isClosed(round) || round.entries.length) return;
  open(startNew ? '開下一輪' : '設定本輪格數', 'goal-template');
  const form = body.querySelector('form');
  form.elements.goal.value = String(round.goal);
  form.onsubmit = event => {
    event.preventDefault();
    const goal = Number(form.elements.goal.value);
    if (!goalIsValid(goal)) return;
    const rounds = startNew ? [...state.rounds, newRound(goal)] : [...state.rounds.slice(0, -1), newRound(goal)];
    if (save({...state, rounds}, true)) {
      $('dialog').close();
      announce(startNew ? '新的一輪開始了' : '已設定本輪目標');
    }
  };
}
$('next').onclick = () => setGoal(true);
$('round-settings').onclick = () => {
  const round = current();
  if (isClosed(round)) return;
  const count = sum(round);
  if (!count) {
    setGoal(false);
    return;
  }
  if (!window.confirm('結束這一輪？已整理的 ' + count + ' 樣會保留在歷史清單。')) return;
  const rounds = [...state.rounds.slice(0, -1), {...round, endedEarly: true}];
  if (save({...state, rounds}, true)) announce('本輪已結束');
};
$('close').onclick = () => $('dialog').close();
$('batch').onclick = () => {
  open('一次蓋多格', 'batch-template');
  const form = body.querySelector('form');
  const remaining = current().goal - sum(current());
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
    done.disabled = isClosed(current());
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
  if (isClosed(current())) {
    const message = document.createElement('p');
    message.textContent = '這輪已結束，開下一輪後就能繼續蓋章。';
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
    summary.textContent = '第 ' + (index + 1) + ' 輪 · ' + (round.endedEarly ? '整理了 ' + sum(round) + ' 樣 · 提前結束' : sum(round) + ' / ' + round.goal);
    details.append(summary);
    const archive = document.createElement('div');
    archive.className = 'grid';
    archive.setAttribute('aria-hidden', 'true');
    for (let i = 0, count = sum(round); i < round.goal; i++) {
      const cell = document.createElement('span');
      cell.className = i < count ? 'cell marked' : 'cell';
      archive.append(cell);
    }
    details.append(archive);
    let end = sum(round);
    for (const entry of [...round.entries].reverse()) {
      const start = end - entry.quantity;
      const row = document.createElement('p');
      const date = new Date(entry.date).toLocaleDateString('zh-TW');
      row.textContent = date + ' · ' + entry.quantity + ' 樣' + (entry.note ? ' · ' + entry.note : '');
      details.append(row);
      for (const [slot, note] of (entry.cellNotes || []).entries()) {
        if (!note || entry.quantity === 1) continue;
        const detail = document.createElement('p');
        detail.textContent = '第 ' + (start + slot + 1) + ' 格 · ' + note;
        details.append(detail);
      }
      end = start;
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
      const backup = migrate(JSON.parse(await file.text()));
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
render();
if (readError) announce('無法讀取本機紀錄，可以從備份還原。');
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch(console.warn);
}
