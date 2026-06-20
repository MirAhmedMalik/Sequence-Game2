// ============================================================
// ui.js — Sequence Table by Mir Ahmed Malik (MULTIPLAYER v2)
// Full upgrade: toasts, CSS chips, timer, tutorial, rematch, AI difficulty
// ============================================================

const socket = io();
let roomCode = null;
let gameState = null;
let myCurrentHand = [];
let myPlayerId = null;

const SUIT_SYMBOLS = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_COLORS  = { S: 'black', H: 'red', D: 'red', C: 'black' };
const BOARD_SIZE = 10;
const FULL_NAMES = {
  A: 'Ace', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five',
  '6': 'Six', '7': 'Seven', '8': 'Eight', '9': 'Nine', '10': 'Ten',
  J: 'Jack', Q: 'Queen', K: 'King'
};
const SUIT_FULL = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };

let selectedCard = null;
let validCells   = [];

// ─── Jack helpers ───
const TWO_EYED_JACKS = ['JD', 'JC'];
const ONE_EYED_JACKS  = ['JH', 'JS'];
function isTwoEyedJack(c) { return TWO_EYED_JACKS.includes(c); }
function isOneEyedJack(c) { return ONE_EYED_JACKS.includes(c); }
function isJack(c) { return isTwoEyedJack(c) || isOneEyedJack(c); }

// ─── Color map ───
const COLOR_CLASS = { blue: 'chip-blue', green: 'chip-green', red: 'chip-red', purple: 'chip-purple' };

// ─── Procedural Audio Engine ───
const SFX = {
  ctx: null,
  init() {
    if (!this.ctx && window.AudioContext)
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
  },
  playTone(freq, type, duration, vol = 0.1, delay = 0) {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const osc  = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime + delay);
    gain.gain.setValueAtTime(vol, this.ctx.currentTime + delay);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + delay + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(this.ctx.currentTime + delay);
    osc.stop(this.ctx.currentTime + delay + duration);
  },
  select() { // card select — soft rustle
    this.init();
    this.playTone(320, 'triangle', 0.08, 0.07);
    this.playTone(260, 'triangle', 0.07, 0.04, 0.04);
  },
  chip() { // satisfying thunk
    this.init();
    this.playTone(180, 'sine', 0.06, 0.12);
    this.playTone(600, 'square', 0.04, 0.06, 0.02);
    this.playTone(900, 'sine', 0.08, 0.08, 0.04);
  },
  tick() { // valid cell hover tick
    this.init();
    this.playTone(1200, 'sine', 0.03, 0.04);
  },
  sequence() { // ascending melody on new sequence
    this.init();
    [523, 659, 784, 1047].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'sine', 0.35, 0.14), i * 100));
  },
  opponentPlays() { // subtle low tone
    this.init();
    this.playTone(160, 'triangle', 0.1, 0.06);
  },
  timerWarn() { // tick-tock at 10s
    this.init();
    this.playTone(880, 'square', 0.04, 0.07);
  },
  win() {
    this.init();
    [440, 554, 659, 880].forEach((f, i) =>
      setTimeout(() => this.playTone(f, 'sine', 0.6, 0.16), i * 160));
  }
};

// ─── Toast System ───
function showToast(msg, type = 'info', duration = 3000) {
  const container = document.getElementById('toast-container');
  const icons = { info: 'ℹ️', error: '❌', success: '✅', warn: '⚠️' };
  const t = document.createElement('div');
  t.className = `toast toast-${type}`;
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${msg}</span>`;
  container.appendChild(t);
  setTimeout(() => {
    t.classList.add('toast-out');
    setTimeout(() => t.remove(), 280);
  }, duration);
}

// ─── Confetti ───
function launchConfetti() {
  const colors = ['#ffd54f','#448aff','#00e676','#ff5252','#e040fb','#ff9800','#ffffff'];
  for (let i = 0; i < 80; i++) {
    setTimeout(() => {
      const p = document.createElement('div');
      p.className = 'confetti-piece';
      p.style.left = Math.random() * 100 + 'vw';
      p.style.background = colors[Math.floor(Math.random() * colors.length)];
      p.style.transform = `rotate(${Math.random() * 360}deg)`;
      p.style.animationDuration = (2.5 + Math.random() * 2) + 's';
      p.style.animationDelay = (Math.random() * 0.8) + 's';
      p.style.width = (8 + Math.random() * 8) + 'px';
      p.style.height = (12 + Math.random() * 10) + 'px';
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 5000);
    }, i * 25);
  }
}

// ─── Card display helpers ───
function formatCard(code) {
  if (code === 'FREE') return '★';
  const rank = code.slice(0, -1), suit = code.slice(-1);
  return rank + (SUIT_SYMBOLS[suit] || suit);
}
function cardSuitClass(code) {
  if (!code || code === 'FREE') return '';
  return SUIT_COLORS[code.slice(-1)] === 'red' ? 'suit-red' : 'suit-black';
}
function cardTooltipText(card) {
  if (!card) return '';
  const rank = card.slice(0, -1), suit = card.slice(-1);
  const rankName = FULL_NAMES[rank] || rank;
  const suitName = SUIT_FULL[suit] || suit;
  if (isTwoEyedJack(card)) return `${rankName} of ${suitName} — 🃏 Wild (place anywhere)`;
  if (isOneEyedJack(card)) return `${rankName} of ${suitName} — ✂️ Remove opponent's chip`;
  return `${rankName} of ${suitName}`;
}

// ─── Turn Timer ───
let timerInterval = null;
let timerSeconds = 30;
const TURN_DURATION = 30;

function startTimer(isMyTurn) {
  clearInterval(timerInterval);
  timerSeconds = TURN_DURATION;
  const bar = document.getElementById('turn-timer-bar');
  const label = document.getElementById('turn-timer-label');
  if (!bar || !label) return;

  bar.classList.remove('warning');
  bar.style.width = '100%';
  label.textContent = TURN_DURATION + 's';

  timerInterval = setInterval(() => {
    timerSeconds--;
    const pct = Math.max(0, (timerSeconds / TURN_DURATION) * 100);
    bar.style.width = pct + '%';
    label.textContent = timerSeconds + 's';

    if (timerSeconds <= 10 && !bar.classList.contains('warning')) {
      bar.classList.add('warning');
      if (isMyTurn) SFX.timerWarn();
    }
    if (timerSeconds <= 0) {
      clearInterval(timerInterval);
      if (isMyTurn) showToast("Time's up! Your turn was skipped.", 'warn');
    }
  }, 1000);
}

// ─── Tutorial ───
function showTutorialIfNew() {
  if (!localStorage.getItem('seq_tutorial_seen')) {
    document.getElementById('tutorial-overlay').classList.remove('hidden');
  }
}
document.addEventListener('DOMContentLoaded', () => {
  // ─── Splash Screen ───
  const splashBtn = document.getElementById('btn-enter-game');
  if (splashBtn) {
    splashBtn.addEventListener('click', () => {
      SFX.init(); SFX.sequence(); // Play an epic sound
      document.getElementById('splash-screen').classList.add('hidden');
    });
  }

  showTutorialIfNew();
  document.getElementById('btn-tut-ok').addEventListener('click', () => {
    localStorage.setItem('seq_tutorial_seen', '1');
    document.getElementById('tutorial-overlay').classList.add('hidden');
  });

  // Help button re-shows tutorial
  document.getElementById('btn-help').addEventListener('click', () => {
    document.getElementById('tutorial-overlay').classList.remove('hidden');
  });

  // Rules toggle
  document.getElementById('btn-rules').addEventListener('click', () => {
    document.getElementById('rules-text').classList.toggle('hidden');
  });

  // ─── Socket connect ───
  myPlayerId = socket.id;
  socket.on('connect', () => { myPlayerId = socket.id; });

  // ─── Play vs Bots ───
  document.getElementById('btn-play-bots').addEventListener('click', () => {
    SFX.init(); SFX.chip();
    const name = getPlayerName();
    const botCount   = parseInt(document.querySelector('input[name="bots"]:checked')?.value || '2', 10);
    const difficulty = document.querySelector('input[name="difficulty"]:checked')?.value || 'medium';
    socket.emit('createRoomVersusBots', { botCount, difficulty, name }, (res) => {
      if (res.success) {
        roomCode = res.roomCode;
        showToast(`Starting vs ${botCount} ${difficulty} bot${botCount > 1 ? 's' : ''}…`, 'info');
      } else {
        showToast(res.message || 'Failed to create game', 'error');
      }
    });
  });

  // ─── Create room ───
  document.getElementById('btn-create-room').addEventListener('click', () => {
    SFX.init(); SFX.chip();
    const name = getPlayerName();
    socket.emit('createRoom', { name }, (res) => {
      if (res.success) {
        roomCode = res.roomCode;
        updateLobbyUI(res.state);
      } else {
        showToast(res.message || 'Failed to create room', 'error');
      }
    });
  });

  // ─── Join room ───
  document.getElementById('btn-join-room').addEventListener('click', () => {
    SFX.init(); SFX.chip();
    const code = document.getElementById('join-room-code').value.toUpperCase().trim();
    const name = getPlayerName();
    if (!code) { showToast('Enter a room code first!', 'warn'); return; }
    socket.emit('joinRoom', { code, name }, (res) => {
      if (res.success) { roomCode = code; updateLobbyUI(res.state); }
      else showToast(res.message, 'error');
    });
  });

  // ─── Start game ───
  document.getElementById('btn-start-game').addEventListener('click', () => {
    socket.emit('startGame', roomCode);
  });

  // ─── Rematch ───
  document.getElementById('btn-rematch').addEventListener('click', () => {
    socket.emit('rematch', roomCode, (res) => {
      if (!res || !res.ok) showToast('Rematch failed — try again.', 'warn');
    });
  });
});

function getPlayerName() {
  const n = (document.getElementById('player-name')?.value || '').trim();
  return n || 'Player';
}

// ─── Socket events ───
socket.on('lobbyUpdate', updateLobbyUI);

socket.on('gameStarted', () => {
  document.getElementById('main-menu').classList.add('hidden');
  showToast('Game started! Good luck! 🎮', 'success');
});

socket.on('gameStateUpdate', (state) => {
  const prevIdx = gameState?.currentPlayerIndex;
  gameState = state;
  renderAll(prevIdx !== state.currentPlayerIndex);
});

socket.on('handUpdate', (hand) => {
  myCurrentHand = hand;
  renderHand();
});

socket.on('rematchStarted', () => {
  document.getElementById('win-modal').classList.add('hidden');
  selectedCard = null;
  validCells = [];
  showToast('Rematch started!', 'success');
});

// ─── Lobby UI ───
function updateLobbyUI(roomState) {
  if (!roomState) return;
  const statusDiv = document.getElementById('lobby-status');
  const startBtn  = document.getElementById('btn-start-game');
  const isHost    = roomState.host === myPlayerId;

  const colors = ['blue','green','red','purple'];
  let html = `<div style="margin-bottom:10px;">
    <div class="room-code-badge" id="code-badge" title="Click to copy">
      <span class="room-code-val">${roomState.roomCode}</span>
      <span class="room-code-copy">📋 tap to copy</span>
    </div>
  </div>
  <div style="font-size:0.76rem; color:var(--text-muted); margin-bottom:8px;">Players (${roomState.players.length}/3):</div>`;

  roomState.players.forEach((p, i) => {
    const col = colors[i] || 'blue';
    html += `<div class="lobby-player">
      <div class="lobby-avatar" style="background:var(--chip-${col})">
        ${(p.name || p.color)[0].toUpperCase()}
      </div>
      <span>${p.name || p.color} ${p.id === myPlayerId ? '<strong>(You)</strong>' : ''}</span>
    </div>`;
  });

  const waiting = 3 - roomState.players.length;
  if (waiting > 0 && roomState.players.length < 3) {
    html += `<div class="lobby-waiting">
      <span>Waiting for players</span>
      <span class="lobby-dots"><span>.</span><span>.</span><span>.</span></span>
    </div>`;
  }

  statusDiv.innerHTML = html;

  // Copy badge click
  const badge = document.getElementById('code-badge');
  if (badge) {
    badge.onclick = () => {
      navigator.clipboard.writeText(roomState.roomCode).then(() =>
        showToast(`Room code ${roomState.roomCode} copied!`, 'success', 2000));
    };
  }

  if (roomState.players.length >= 2)
    startBtn.classList.remove('hidden');
  else
    startBtn.classList.add('hidden');
}

// ─── Valid cells helper ───
function getValidCellsForCard(card) {
  if (!gameState) return [];
  const valid = [];
  if (isTwoEyedJack(card)) {
    for (const row of gameState.grid) for (const cell of row)
      if (!cell.isFree && cell.owner === null) valid.push({ row: cell.row, col: cell.col });
  } else if (isOneEyedJack(card)) {
    for (const row of gameState.grid) for (const cell of row)
      if (!cell.isFree && cell.owner !== null && cell.owner !== myPlayerId && cell.sequenceCount === 0)
        valid.push({ row: cell.row, col: cell.col });
  } else {
    const locs = gameState.cardLocations[card] || [];
    for (const loc of locs) {
      const cell = gameState.grid[loc.row][loc.col];
      if (cell.owner === null) valid.push(loc);
    }
  }
  return valid;
}

function isCardDead(card) {
  if (!gameState || isJack(card)) return false;
  const locs = gameState.cardLocations[card] || [];
  if (!locs.length) return false;
  return locs.every(loc => gameState.grid[loc.row][loc.col].owner !== null);
}

// ─── Board renderer ───
function renderBoard() {
  if (!gameState) return;
  const boardEl = document.getElementById('board');
  boardEl.innerHTML = '';
  const currentPlayerId = gameState.players[gameState.currentPlayerIndex]?.id;
  const isMyTurn = currentPlayerId === myPlayerId && !gameState.winner;

  for (let row = 0; row < BOARD_SIZE; row++) {
    for (let col = 0; col < BOARD_SIZE; col++) {
      const cell = gameState.grid[row][col];
      const div  = document.createElement('div');
      div.className = 'cell';
      div.dataset.row = row;
      div.dataset.col = col;

      if (cell.isFree) {
        div.classList.add('cell-free');
        div.innerHTML = `<div class="card-inner"><span class="card-center">★</span></div>`;
      } else {
        const suitCls = cardSuitClass(cell.card);
        const rank = cell.card.slice(0, -1);
        const suit = SUIT_SYMBOLS[cell.card.slice(-1)] || cell.card.slice(-1);
        div.innerHTML = `
          <div class="card-inner ${suitCls}">
            <div class="card-corner">${rank}<br>${suit}</div>
            <div class="card-center">${suit}</div>
          </div>`;
      }

      // CSS chip
      if (cell.owner && cell.owner !== 'FREE') {
        div.classList.add('has-chip');
        const pObj = gameState.players.find(p => p.id === cell.owner);
        const chipClass = pObj ? (COLOR_CLASS[pObj.color] || 'chip-blue') : 'chip-blue';

        // Glow own chips on my turn
        const isMyChip = cell.owner === myPlayerId;
        const chipDot = document.createElement('span');
        chipDot.className = `chip-dot ${chipClass}`;
        if (isMyTurn && isMyChip) div.classList.add('my-chip-glow');
        div.appendChild(chipDot);
      }

      if (cell.sequenceCount > 0) div.classList.add('in-sequence');

      if (validCells.some(v => v.row === row && v.col === col)) {
        div.classList.add('valid-target');
        div.addEventListener('click', () => onCellClick(row, col));
        div.addEventListener('mouseenter', () => SFX.tick());
      }

      boardEl.appendChild(div);
    }
  }
}

// ─── Hand renderer ───
function renderHand() {
  if (!gameState) return;
  const handEl = document.getElementById('hand-cards');
  handEl.innerHTML = '';
  const currentPlayerId = gameState.players[gameState.currentPlayerIndex]?.id;
  const isMyTurn = currentPlayerId === myPlayerId && !gameState.winner;

  myCurrentHand.forEach((card) => {
    const btn = document.createElement('button');
    btn.className = 'hand-card ' + cardSuitClass(card);
    btn.dataset.card = card;

    const rank = card.slice(0, -1);
    const suit = SUIT_SYMBOLS[card.slice(-1)] || card.slice(-1);
    const tooltip = cardTooltipText(card);

    btn.innerHTML = `
      <div class="card-corner">${rank}<br>${suit}</div>
      <div class="card-center">${suit}</div>
      <div class="card-tooltip">${tooltip}</div>`;

    if (selectedCard === card) btn.classList.add('selected');
    const dead = isCardDead(card);
    if (dead) btn.classList.add('dead-card');
    if (!isMyTurn) {
      btn.classList.add('disabled');
    } else {
      btn.addEventListener('click', () => onCardClick(card, dead));
    }
    handEl.appendChild(btn);
  });
}

// ─── Info panel ───
function renderInfo(turnChanged) {
  if (!gameState) return;
  const cur   = gameState.players[gameState.currentPlayerIndex];
  const turnEl = document.getElementById('turn-info');
  const modal  = document.getElementById('win-modal');

  if (gameState.winner) {
    clearInterval(timerInterval);
    const wp = gameState.players.find(p => p.id === gameState.winner);
    turnEl.innerHTML = `<span class="winner-text">🏆 ${wp?.name || '?'} wins! 🏆</span>`;
    document.getElementById('win-title').textContent = `🏆 ${wp?.name || '?'} wins! 🏆`;
    modal.classList.remove('hidden');
    launchConfetti();
    SFX.win();
    return;
  }

  modal.classList.add('hidden');
  const isMyTurn = cur?.id === myPlayerId;
  turnEl.innerHTML = `<span class="turn-label">Turn:</span> <span class="turn-name" style="color:var(--chip-${cur?.color || 'blue'})">${cur?.name || '?'} ${isMyTurn ? '<strong>(You)</strong>' : ''}</span>`;

  if (turnChanged) {
    startTimer(isMyTurn);
    if (!isMyTurn) SFX.opponentPlays();
  }

  document.getElementById('draw-count').textContent = gameState.drawPile.length;

  const scoresEl = document.getElementById('scores');
  scoresEl.innerHTML = '';
  for (const p of gameState.players) {
    const d = document.createElement('div');
    d.className = 'score-item';
    d.innerHTML = `
      <span class="score-chip" style="background:var(--chip-${p.color || 'blue'})"></span>
      <span class="score-name">${p.name} ${p.id === myPlayerId ? '(You)' : ''}</span>
      <span class="score-val">${p.sequenceCount} / ${gameState.requiredSequences}</span>`;
    scoresEl.appendChild(d);
  }
}

// ─── Log renderer ───
function renderLog(prevSeqCount) {
  if (!gameState) return;
  const logEl = document.getElementById('game-log');
  logEl.innerHTML = '';
  const recent = gameState.log.slice(-10);
  for (const msg of recent) {
    const li = document.createElement('div');
    li.className = 'log-entry';
    li.textContent = msg;
    logEl.appendChild(li);
  }
  logEl.scrollTop = logEl.scrollHeight;

  // Check if new sequence formed
  const newSeqCount = gameState.confirmedSequences?.length || 0;
  if (prevSeqCount !== undefined && newSeqCount > prevSeqCount) {
    SFX.sequence();
    flashNewSequenceCells();
  }
}

function flashNewSequenceCells() {
  if (!gameState?.confirmedSequences?.length) return;
  const last = gameState.confirmedSequences[gameState.confirmedSequences.length - 1];
  if (!last) return;
  last.cells.forEach(({ row, col }) => {
    const el = document.querySelector(`[data-row="${row}"][data-col="${col}"]`);
    if (el) {
      el.classList.add('seq-flash');
      setTimeout(() => el.classList.remove('seq-flash'), 2000);
    }
  });
}

// ─── Main render ───
let prevSeqCount = 0;
function renderAll(turnChanged = false) {
  if (!gameState) return;
  const curSeq = gameState.confirmedSequences?.length || 0;
  renderBoard();
  renderHand();
  renderInfo(turnChanged);
  renderLog(prevSeqCount);
  prevSeqCount = curSeq;
}

// ─── Interaction handlers ───
function onCardClick(card, isDead) {
  SFX.init();
  if (gameState?.winner) return;

  if (isDead) {
    socket.emit('exchangeDeadCard', { roomCode, card }, (res) => {
      if (res.ok) {
        selectedCard = null; validCells = [];
        showToast('Dead card swapped for a fresh one!', 'success');
        renderAll();
      } else {
        showToast(res.error || 'Cannot swap card now', 'error');
      }
    });
    return;
  }

  SFX.select();
  const boardEl = document.getElementById('board');
  if (selectedCard === card) {
    selectedCard = null; validCells = [];
    boardEl.classList.remove('is-targeting');
  } else {
    selectedCard = card;
    boardEl.classList.add('is-targeting');
    validCells = getValidCellsForCard(card);
    if (validCells.length === 0)
      showToast('No valid spots for this card!', 'warn');
  }
  renderAll();
}

function onCellClick(row, col) {
  if (!selectedCard || gameState?.winner) return;
  SFX.chip();
  socket.emit('playMove', { roomCode, card: selectedCard, row, col }, (res) => {
    if (res.ok) {
      selectedCard = null; validCells = [];
      document.getElementById('board').classList.remove('is-targeting');
    } else {
      showToast(res.error || 'Invalid move!', 'error');
    }
  });
}
