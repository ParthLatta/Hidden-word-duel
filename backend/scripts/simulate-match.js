/**
 * Plays one full match with two bot players against the running server.
 * Usage (server must be running):  node scripts/simulate-match.js
 * The bots only see what a real client sees (word length + revealed tiles);
 * they guess dictionary words that fit the pattern.
 */
const { io } = require('socket.io-client');
const { WORDS } = require('../dist/words/words.data');

const URL = process.env.SERVER_URL || 'http://localhost:3001';

function startBot(name, guessDelayMs) {
  const socket = io(URL, { transports: ['websocket'] });
  const log = (msg) => console.log(`[${name}] ${msg}`);
  let roundId = '';
  let pattern = []; // one letter or null per tile
  let wrong = new Set();

  const candidates = () =>
    WORDS.filter(
      (w) => w.length === pattern.length && !wrong.has(w) && pattern.every((c, i) => !c || w[i] === c),
    );

  socket.on('connect', () => socket.emit('joinLobby', { username: name }));
  socket.on('lobbyJoined', (p) => log(`joined lobby as ${p.username}`));
  socket.on('startRound', (p) => {
    roundId = p.roundId;
    pattern = new Array(p.wordLength).fill(null);
    wrong = new Set();
    log(`round ${p.roundNumber} started, word has ${p.wordLength} letters, scores ${JSON.stringify(p.scores)}`);
  });
  socket.on('tickStart', () => {
    setTimeout(() => {
      const options = candidates();
      if (options.length === 0) return;
      const guess = options[Math.floor(Math.random() * options.length)];
      wrong.add(guess);
      socket.emit('submitGuess', { roundId, guessText: guess });
      log(`guessed "${guess}" (${options.length} candidates)`);
    }, guessDelayMs);
  });
  socket.on('revealTile', (t) => {
    pattern[t.index] = t.letter;
    log(`tile ${t.index} revealed: ${t.letter}`);
  });
  socket.on('guessResult', (r) => r.status !== 'accepted' && log(`guess rejected: ${r.status}`));
  socket.on('roundEnd', (r) => log(`round over, word "${r.revealedWord}", winner ${r.winner ?? 'nobody'}, scores ${JSON.stringify(r.scores)}`));
  socket.on('matchEnd', (m) => {
    log(`MATCH OVER, winner ${m.winner}, final ${JSON.stringify(m.finalScores)}`);
    socket.close();
  });
  socket.on('error', (e) => log(`error ${JSON.stringify(e)}`));
  return socket;
}

startBot("Alice", 800);
startBot("Bob", 1600);
