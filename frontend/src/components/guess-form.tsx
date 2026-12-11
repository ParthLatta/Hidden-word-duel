'use client';

import { useEffect, useState } from 'react';

interface GuessFormProps {
  wordLength: number;
  tickOpen: boolean;
  hasGuessed: boolean;
  problem: string | null;
  onSubmit: (guess: string) => void;
}

export function GuessForm({ wordLength, tickOpen, hasGuessed, problem, onSubmit }: GuessFormProps) {
  const [guess, setGuess] = useState('');

  // A fresh guess is allowed every tick.
  useEffect(() => {
    if (!hasGuessed) setGuess('');
  }, [hasGuessed]);

  const canSubmit = tickOpen && !hasGuessed && guess.length === wordLength;
  const submit = () => {
    if (canSubmit) onSubmit(guess);
  };

  return (
    <div className="mx-auto max-w-sm">
      <div className="flex gap-2">
        <input
          value={guess}
          maxLength={wordLength}
          disabled={!tickOpen || hasGuessed}
          placeholder={`${wordLength}-letter word`}
          autoCapitalize="none"
          autoComplete="off"
          onChange={(e) => setGuess(e.target.value.toLowerCase().replace(/[^a-z]/g, ''))}
          onKeyDown={(e) => e.key === 'Enter' && submit()}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-4 py-3 text-lg lowercase outline-none focus:border-indigo-400 disabled:opacity-50"
        />
        <button
          disabled={!canSubmit}
          onClick={submit}
          className="rounded-lg bg-indigo-500 px-5 py-3 font-semibold transition hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Guess
        </button>
      </div>
      <p className="mt-2 h-5 text-center text-sm text-slate-400">
        {problem ?? (hasGuessed ? 'Guess locked in. Waiting for the tick to end…' : '')}
      </p>
    </div>
  );
}
