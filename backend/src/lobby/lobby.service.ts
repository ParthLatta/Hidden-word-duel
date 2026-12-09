import { Injectable } from '@nestjs/common';

export interface LobbyPlayer {
  playerId: string;
  socketId: string;
  username: string;
}

/**
 * In-memory matchmaking queue. Pure logic (no sockets) so it is trivial to test.
 * Players wait in FIFO order; as soon as two are waiting they are paired.
 */
@Injectable()
export class LobbyService {
  private waiting: LobbyPlayer[] = [];

  /** Adds a player. Returns the matched pair when two players are waiting, else null. */
  join(player: LobbyPlayer): [LobbyPlayer, LobbyPlayer] | null {
    // A socket can only wait once (ignore repeated joinLobby events).
    if (this.waiting.some((p) => p.socketId === player.socketId)) return null;
    this.waiting.push(player);
    if (this.waiting.length < 2) return null;
    const [a, b] = this.waiting.splice(0, 2);
    return [a, b];
  }

  /** Removes a player who disconnected while waiting. */
  leave(socketId: string): void {
    this.waiting = this.waiting.filter((p) => p.socketId !== socketId);
  }

  get waitingCount(): number {
    return this.waiting.length;
  }
}
