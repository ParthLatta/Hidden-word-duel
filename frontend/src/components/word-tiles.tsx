interface WordTilesProps {
  tiles: (string | null)[];
  finalWord?: string; // shown at the end of a round
}

export function WordTiles({ tiles, finalWord }: WordTilesProps) {
  return (
    <div className="flex justify-center gap-2">
      {tiles.map((letter, i) => {
        const shown = letter ?? finalWord?.[i] ?? null;
        const revealedLate = !letter && shown;
        return (
          <div
            key={i}
            className={`flex h-14 w-12 items-center justify-center rounded-lg border-2 text-2xl font-bold uppercase sm:h-16 sm:w-14 ${
              letter
                ? 'border-indigo-400 bg-indigo-500/20'
                : revealedLate
                  ? 'border-slate-600 bg-slate-800 text-slate-400'
                  : 'border-slate-700 bg-slate-900'
            }`}
          >
            {shown}
          </div>
        );
      })}
    </div>
  );
}
