'use client';

import { GuessForm } from '@/components/guess-form';
import { MatchResult } from '@/components/match-result';
import { Scoreboard } from '@/components/scoreboard';
import { TickTimer } from '@/components/tick-timer';
import { WordTiles } from '@/components/word-tiles';
import { GameState, usernameOf } from '@/lib/game-reducer';

interface GameBoardProps {
  state: GameState;
  onGuess: (guess: string) => void;
  onPlayAgain: () => void;
}

export function GameBoard({ state, onGuess, onPlayAgain }: GameBoardProps) {
  const { phase, me, roundResult, matchResult } = state;
  const matchOver = phase === 'matchOver';
  const roundFinished = phase === 'roundOver' || matchOver;

  return (
    <div className="w-full space-y-8">
      <Scoreboard
        players={state.players}
        scores={state.scores}
        meId={me?.playerId}
        roundNumber={state.roundNumber}
      />

      <WordTiles tiles={state.tiles} finalWord={roundFinished ? roundResult?.word : undefined} />

      {phase === 'playing' && (
        <>
          <TickTimer
            active={state.tickOpen}
            endsAt={state.tickEndsAt}
            clockOffset={state.clockOffset}
            tickMs={state.tickMs}
          />
          <GuessForm
            wordLength={state.tiles.length}
            tickOpen={state.tickOpen}
            hasGuessed={state.hasGuessed}
            problem={state.guessProblem}
            onSubmit={onGuess}
          />
        </>
      )}

      {phase === 'roundOver' && roundResult && (
        <p className="text-center text-lg">
          {roundResult.winnerId
            ? `${usernameOf(state, roundResult.winnerId)} got it!`
            : 'No point this round.'}{' '}
          <span className="text-slate-400">Next round starting…</span>
        </p>
      )}

      {matchOver && matchResult && (
        <MatchResult
          headline={
            matchResult.winnerId === 'draw'
              ? "It's a draw!"
              : matchResult.winnerId === me?.playerId
                ? 'You won the match!'
                : `${usernameOf(state, matchResult.winnerId)} won the match`
          }
          detail={matchResult.reason === 'opponent-disconnected' ? 'Your opponent left the game.' : null}
          onPlayAgain={onPlayAgain}
        />
      )}

      {state.message && <p className="text-center text-sm text-amber-400">{state.message}</p>}
    </div>
  );
}
