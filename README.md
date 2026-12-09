# Hidden Word Duel

Real-time 2-player word guessing game.
Stack: Next.js + Tailwind, NestJS (WebSocket gateway), PostgreSQL + Prisma.

See `backend/` and `frontend/` for each app. Full docs are added as the project grows.

## Backend (NestJS) – run

```bash
cd backend
npm install
npm run start:dev      # WebSocket server on :3001
npm test               # unit tests
```

## Socket protocol

Client -> server
| Event | Payload |
|---|---|
| `joinLobby` | `{ username }` |
| `submitGuess` | `{ roundId, guessText }` |

Server -> client
| Event | Payload |
|---|---|
| `lobbyJoined` | `{ playerId, username }` |
| `startRound` | `{ roundId, roundNumber, wordLength, players, scores }` |
| `tickStart` | `{ roundId, unrevealedIndexes, tickMs, endsAt, serverTime }` |
| `guessResult` (private) | `{ roundId, status: accepted \| late \| duplicate }` |
| `tickEnd` | `{ roundId }` |
| `revealTile` | `{ roundId, index, letter }` |
| `roundEnd` | `{ roundId, winner, revealedWord, scores }` |
| `matchEnd` | `{ winner \| 'draw', finalScores, reason? }` |

## Game rules (as implemented)
- One guess per player per tick; guesses are resolved when the tick ends (or early when both have guessed).
- Only one correct player in a tick wins the round; both correct in the same tick is a draw (no points).
- Match ends at 3 points or after 5 rounds (higher score wins, equal is a draw).
- A disconnect starts a grace timer; if the player does not return the opponent wins the match.
