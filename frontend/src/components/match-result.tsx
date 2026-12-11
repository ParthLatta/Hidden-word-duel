interface MatchResultProps {
  headline: string;
  detail: string | null;
  onPlayAgain: () => void;
}

export function MatchResult({ headline, detail, onPlayAgain }: MatchResultProps) {
  return (
    <div className="mt-8 rounded-2xl border border-slate-800 bg-slate-900 p-8 text-center">
      <h2 className="text-3xl font-bold">{headline}</h2>
      {detail && <p className="mt-2 text-slate-400">{detail}</p>}
      <button
        onClick={onPlayAgain}
        className="mt-6 rounded-lg bg-indigo-500 px-6 py-3 font-semibold transition hover:bg-indigo-400"
      >
        Play again
      </button>
    </div>
  );
}
