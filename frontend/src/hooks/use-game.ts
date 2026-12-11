'use client';

import { useCallback, useEffect, useReducer, useRef } from 'react';
import { io, Socket } from 'socket.io-client';
import { ClientEvent, ServerEvent } from '@/lib/events';
import { gameReducer, initialState } from '@/lib/game-reducer';

const SERVER_URL = process.env.NEXT_PUBLIC_SERVER_URL ?? 'http://localhost:3001';

/** Owns the socket connection and turns server events into reducer actions. */
export function useGame() {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const socketRef = useRef<Socket | null>(null);
  const roundIdRef = useRef('');
  roundIdRef.current = state.roundId;

  const disconnect = useCallback(() => {
    socketRef.current?.removeAllListeners();
    socketRef.current?.close();
    socketRef.current = null;
  }, []);

  useEffect(() => disconnect, [disconnect]);

  const join = useCallback(
    (username: string) => {
      disconnect();
      dispatch({ type: 'joinRequested' });

      const socket = io(SERVER_URL, { transports: ['websocket'] });
      socketRef.current = socket;

      socket.on('connect', () => socket.emit(ClientEvent.JoinLobby, { username }));
      socket.on('connect_error', () =>
        dispatch({ type: 'connectionLost', message: 'Cannot reach the game server.' }),
      );
      socket.on('disconnect', () =>
        dispatch({ type: 'connectionLost', message: 'Connection to the server was lost.' }),
      );

      socket.on(ServerEvent.LobbyJoined, (payload) => dispatch({ type: 'lobbyJoined', payload }));
      socket.on(ServerEvent.StartRound, (payload) => dispatch({ type: 'startRound', payload }));
      socket.on(ServerEvent.TickStart, (payload) =>
        dispatch({ type: 'tickStart', payload, receivedAt: Date.now() }),
      );
      socket.on(ServerEvent.TickEnd, (payload) => dispatch({ type: 'tickEnd', payload }));
      socket.on(ServerEvent.RevealTile, (payload) => dispatch({ type: 'revealTile', payload }));
      socket.on(ServerEvent.RoundEnd, (payload) => dispatch({ type: 'roundEnd', payload }));
      socket.on(ServerEvent.MatchEnd, (payload) => dispatch({ type: 'matchEnd', payload }));
      socket.on(ServerEvent.GuessResult, (payload) => dispatch({ type: 'guessResult', payload }));
      socket.on(ServerEvent.Error, (payload) => dispatch({ type: 'serverError', payload }));
    },
    [disconnect],
  );

  const submitGuess = useCallback((guessText: string) => {
    socketRef.current?.emit(ClientEvent.SubmitGuess, { roundId: roundIdRef.current, guessText });
    dispatch({ type: 'guessSent' });
  }, []);

  const playAgain = useCallback(() => {
    disconnect();
    dispatch({ type: 'reset' });
  }, [disconnect]);

  return { state, join, submitGuess, playAgain };
}
