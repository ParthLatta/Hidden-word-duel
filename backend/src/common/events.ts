/** Socket event names shared by server and clients (single source of truth). */
export enum ServerEvent {
  StartRound = 'startRound',
  TickStart = 'tickStart',
  TickEnd = 'tickEnd',
  RevealTile = 'revealTile',
  RoundEnd = 'roundEnd',
  MatchEnd = 'matchEnd',
  GuessResult = 'guessResult', // private ack to the submitting player only
  LobbyJoined = 'lobbyJoined',
  Error = 'error',
}

export enum ClientEvent {
  JoinLobby = 'joinLobby',
  SubmitGuess = 'submitGuess',
}
