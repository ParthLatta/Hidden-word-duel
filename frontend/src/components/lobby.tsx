'use client';

import { useState } from 'react';

interface LobbyProps {
  queueing: boolean;
  message: string | null;
  onJoin: (username: string) => void;
}

export function Lobby({ queueing, message, onJoin }: LobbyProps) {
  const [username, setUsername] = useState('');
  const trimmed = username.trim();

  if (queueing) {
    return (
      <div className="text-center">
        <div className="mx-auto mb-6 h-10 w-10 animate-spin rounded-full border-4 border-slate-700 border-t-indigo-400" />
        <p className="text-lg font-medium">Waiting for an opponent…</p>
        <p className="mt-1 text-sm text-slate-400">Open this page in a second tab to play yourself.</p>
      </div>
    );
  }

  return (
    <div className="text-center">
      <h1 className="text-4xl font-bold tracking-tight">Hidden Word Duel</h1>
      <p className="mx-auto mt-3 max-w-sm text-slate-400">
        A tile is revealed every few seconds. Guess the word before your opponent does.
      </p>

      {message && <p className="mt-4 text-sm text-amber-400">{message}</p>}

      <div className="mx-auto mt-8 max-w-xs">
        <input
          value={username}
          maxLength={20}
          autoFocus
          placeholder="Your name"
          onChange={(e) => setUsername(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && trimmed && onJoin(trimmed)}
          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-center text-lg outline-none focus:border-indigo-400"
        />
        <button
          disabled={!trimmed}
          onClick={() => onJoin(trimmed)}
          className="mt-3 w-full rounded-lg bg-indigo-500 px-4 py-3 font-semibold transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Find a match
        </button>
      </div>
    </div>
  );
}
