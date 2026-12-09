import { LobbyService } from './lobby.service';

const player = (n: number) => ({ playerId: `p${n}`, socketId: `s${n}`, username: `user${n}` });

describe('LobbyService', () => {
  it('keeps the first player waiting', () => {
    const lobby = new LobbyService();
    expect(lobby.join(player(1))).toBeNull();
    expect(lobby.waitingCount).toBe(1);
  });

  it('pairs two players in join order and empties the queue', () => {
    const lobby = new LobbyService();
    lobby.join(player(1));
    expect(lobby.join(player(2))).toEqual([player(1), player(2)]);
    expect(lobby.waitingCount).toBe(0);
  });

  it('ignores a socket joining twice', () => {
    const lobby = new LobbyService();
    lobby.join(player(1));
    expect(lobby.join(player(1))).toBeNull();
    expect(lobby.waitingCount).toBe(1);
  });

  it('removes players who leave while waiting', () => {
    const lobby = new LobbyService();
    lobby.join(player(1));
    lobby.leave('s1');
    expect(lobby.join(player(2))).toBeNull();
  });
});
