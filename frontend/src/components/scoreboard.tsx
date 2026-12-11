import type { PlayerInfo, Scores } from '@/lib/events';

interface ScoreboardProps {
  players: PlayerInfo[];
  scores: Scores;
  meId: string | undefined;
  roundNumber: number;
}

export function Scoreboard({ players, scores, meId, roundNumber }: ScoreboardProps) {
  return (
    <div className="flex items-center justify-between gap-4">
      {players.map((player) => (
        <div
          key={player.playerId}
          className={`flex-1 rounded-xl border px-4 py-3 ${
            player.playerId === meId ? 'border-indigo-400 bg-indigo-500/10' : 'border-slate-800 bg-slate-900'
          }`}
        >
          <p className="truncate text-sm text-slate-400">
            {player.username}
            {player.playerId === meId && ' (you)'}
          </p>
          <p className="text-3xl font-bold">{scores[player.playerId] ?? 0}</p>
        </div>
      ))}
      <p className="w-16 text-center text-xs uppercase tracking-wide text-slate-500">
        Round
        <span className="block text-2xl font-semibold text-slate-300">{roundNumber}</span>
      </p>
    </div>
  );
}
