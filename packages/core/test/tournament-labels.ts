import type { TournamentExportLabels } from '../src/interchange/tournament-export';

/** Textos em inglês usados nos testes de exportação de torneios. */
export const tournamentLabels: TournamentExportLabels = {
  headers: {
    tournament: 'Tournament',
    date: 'Date',
    format: 'Format',
    deck: 'Deck',
    round: 'Round',
    stage: 'Stage',
    result: 'Result',
    matchType: 'Type',
    games: 'Games',
    firstGame: 'Started game 1',
    decidedBy: 'Decided by',
    opponentChampion: 'Opponent Champion',
    opponentDeck: 'Opponent deck',
    opponentName: 'Opponent',
    comment: 'Comment',
    list: 'List',
    listCode: 'List code',
  },
  round: (n) => `Round ${n}`,
  stage: { swiss: 'Swiss', playoff: 'Playoff' },
  result: { win: 'win', loss: 'loss', draw: 'draw', bye: 'bye', noShow: 'no show' },
  matchType: { bo1: 'Bo1', bo3: 'Bo3' },
  started: { me: 'me', opponent: 'opponent' },
  decidedBy: { random: 'die roll', standing: 'standing' },
  list: { decklist: 'decklist', photo: 'photo' },
  format: (id) => id.toLowerCase(),
  record: (w, l, d, b, n) => `${w}-${l}-${d}${b ? `, ${b} bye` : ''}${n ? `, ${n} no show` : ''}`,
};
