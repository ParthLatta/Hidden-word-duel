import { randomUUID } from 'crypto';
import { Inject } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { ClientEvent, ServerEvent } from '../common/events';
import { LobbyPlayer, LobbyService } from '../lobby/lobby.service';
import { MATCH_STORE, MatchStore } from '../persistence/match-store';
import { WordsService } from '../words/words.service';
import { GameEmitter, GameSession } from './game-session';

interface JoinLobbyBody {
  username?: unknown;
}
interface SubmitGuessBody {
  roundId?: unknown;
  guessText?: unknown;
  timestamp?: unknown;
}

/**
 * Thin socket layer: validates input, maps sockets <-> players, and delegates
 * all game rules to LobbyService / GameSession. No game logic lives here.
 */
@WebSocketGateway({ cors: { origin: process.env.FRONTEND_URL ?? 'http://localhost:3000' } })
export class GameGateway implements OnGatewayDisconnect {
  @WebSocketServer() private server!: Server;

  private readonly sessionByPlayer = new Map<string, GameSession>();
  private readonly socketByPlayer = new Map<string, string>();

  constructor(
    private readonly lobby: LobbyService,
    private readonly words: WordsService,
    @Inject(MATCH_STORE) private readonly store: MatchStore,
  ) {}

  @SubscribeMessage(ClientEvent.JoinLobby)
  handleJoinLobby(@ConnectedSocket() client: Socket, @MessageBody() body: JoinLobbyBody): void {
    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    if (username.length < 1 || username.length > 20) {
      client.emit(ServerEvent.Error, { code: 'invalid-username' });
      return;
    }
    if (client.data.playerId) return; // already in lobby or a match

    // The server assigns the identity; clients can't claim to be someone else.
    const playerId = randomUUID();
    client.data.playerId = playerId;
    this.socketByPlayer.set(playerId, client.id);
    client.emit(ServerEvent.LobbyJoined, { playerId, username });

    const pair = this.lobby.join({ playerId, socketId: client.id, username });
    if (pair) this.startMatch(pair);
  }

  @SubscribeMessage(ClientEvent.SubmitGuess)
  handleSubmitGuess(@ConnectedSocket() client: Socket, @MessageBody() body: SubmitGuessBody): void {
    const playerId: string | undefined = client.data.playerId;
    const session = playerId ? this.sessionByPlayer.get(playerId) : undefined;
    if (!playerId || !session || typeof body?.roundId !== 'string' || typeof body?.guessText !== 'string') {
      client.emit(ServerEvent.Error, { code: 'invalid-guess' });
      return;
    }
    // Server time is authoritative; the client's timestamp is never trusted for ordering.
    session.submitGuess(playerId, body.roundId, body.guessText.slice(0, 50));
  }

  handleDisconnect(client: Socket): void {
    this.lobby.leave(client.id);
    const playerId: string | undefined = client.data.playerId;
    if (!playerId) return;
    this.sessionByPlayer.get(playerId)?.handleDisconnect(playerId);
    this.socketByPlayer.delete(playerId);
  }

  private startMatch([p1, p2]: [LobbyPlayer, LobbyPlayer]): void {
    const matchId = randomUUID();
    const room = `match:${matchId}`;
    [p1, p2].forEach((p) => this.server.in(p.socketId).socketsJoin(room));

    const emitter: GameEmitter = {
      broadcast: (event, payload) => this.server.to(room).emit(event, payload),
      toPlayer: (playerId, event, payload) => {
        const socketId = this.socketByPlayer.get(playerId);
        if (socketId) this.server.to(socketId).emit(event, payload);
      },
    };

    const session = new GameSession(
      matchId,
      [
        { playerId: p1.playerId, username: p1.username },
        { playerId: p2.playerId, username: p2.username },
      ],
      emitter,
      this.words,
      () => this.cleanup(room, [p1.playerId, p2.playerId]),
      undefined,
      this.store,
    );
    this.sessionByPlayer.set(p1.playerId, session);
    this.sessionByPlayer.set(p2.playerId, session);
    session.start();
  }

  /** Frees maps/rooms after a match so players can queue again. */
  private cleanup(room: string, playerIds: string[]): void {
    this.server.in(room).socketsLeave(room);
    playerIds.forEach((id) => {
      this.sessionByPlayer.delete(id);
      const socketId = this.socketByPlayer.get(id);
      if (socketId) {
        const socket = this.server.sockets.sockets.get(socketId);
        if (socket) socket.data.playerId = undefined; // allow joining the lobby again
      }
      this.socketByPlayer.delete(id);
    });
  }
}
