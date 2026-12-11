'use client';

import { useEffect, useState } from 'react';

interface TickTimerProps {
  active: boolean;
  endsAt: number; // server clock
  clockOffset: number; // serverTime - clientTime
  tickMs: number;
}

/** Counts down to the end of the guess window using the server's clock. */
export function TickTimer({ active, endsAt, clockOffset, tickMs }: TickTimerProps) {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!active) {
      setRemainingMs(0);
      return;
    }
    const update = () => setRemainingMs(Math.max(0, endsAt - (Date.now() + clockOffset)));
    update();
    const id = setInterval(update, 100);
    return () => clearInterval(id);
  }, [active, endsAt, clockOffset]);

  const percent = tickMs > 0 ? (remainingMs / tickMs) * 100 : 0;

  return (
    <div>
      <div className="h-2 overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-indigo-400 transition-[width] duration-100 ease-linear"
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="mt-1 text-right text-xs text-slate-500">
        {active ? `${(remainingMs / 1000).toFixed(1)}s to guess` : 'Next tile soon…'}
      </p>
    </div>
  );
}
