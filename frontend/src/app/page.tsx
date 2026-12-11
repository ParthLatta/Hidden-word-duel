'use client';

import { GameBoard } from '@/components/game-board';
import { Lobby } from '@/components/lobby';
import { useGame } from '@/hooks/use-game';

export default function HomePage() {
  const { state, join, submitGuess, playAgain } = useGame();
  const inLobby = state.phase === 'idle' || state.phase === 'queueing';

  return (
    <main className="mx-auto flex min-h-screen max-w-xl items-center px-4 py-10">
      {inLobby ? (
        <div className="w-full">
          <Lobby queueing={state.phase === 'queueing'} message={state.message} onJoin={join} />
        </div>
      ) : (
        <GameBoard state={state} onGuess={submitGuess} onPlayAgain={playAgain} />
      )}
    </main>
  );
}
