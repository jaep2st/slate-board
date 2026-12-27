// What to track. Add or remove a league here and the rest follows.
const S = (stats, label, extra = {}) => ({ stats, label, ...extra });

const HOOPS = {
  player_points: S(['points'], 'Points'),
  player_rebounds: S(['rebounds'], 'Rebounds'),
  player_assists: S(['assists'], 'Assists'),
  player_threes: S(['threes'], '3-pointers'),
  player_steals: S(['steals'], 'Steals'),
  player_blocks: S(['blocks'], 'Blocks'),
  player_turnovers: S(['turnovers'], 'Turnovers'),
  player_points_rebounds_assists: S(['points', 'rebounds', 'assists'], 'Pts+Reb+Ast'),
  player_points_rebounds: S(['points', 'rebounds'], 'Pts+Reb'),
  player_points_assists: S(['points', 'assists'], 'Pts+Ast'),
  player_rebounds_assists: S(['rebounds', 'assists'], 'Reb+Ast'),
  player_blocks_steals: S(['blocks', 'steals'], 'Blk+Stl'),
};
const FOOTBALL = {
  player_pass_yds: S(['passing_yards'], 'Pass yards', { need: 1 }),
  player_pass_tds: S(['passing_tds'], 'Pass TDs', { need: 'passing_yards' }),
  player_pass_completions: S(['passing_completions'], 'Completions', { need: 1 }),
  player_pass_attempts: S(['passing_attempts'], 'Pass attempts', { need: 1 }),
  player_pass_interceptions: S(['interceptions'], 'Interceptions', { need: 'passing_yards' }),
  player_rush_yds: S(['rushing_yards'], 'Rush yards'),
  player_rush_attempts: S(['rushing_attempts'], 'Rush attempts'),
  player_reception_yds: S(['receiving_yards'], 'Receiving yards'),
  player_receptions: S(['receptions'], 'Receptions'),
  player_rush_reception_yds: S(['rushing_yards', 'receiving_yards'], 'Rush+Rec yards'),
  player_pass_rush_yds: S(['passing_yards', 'rushing_yards'], 'Pass+Rush yards', { need: 'passing_yards' }),
  player_anytime_td: S(['anytime_td'], 'Anytime TD', { thr: 1 }),
  player_2plus_td: S(['rushing_tds', 'receiving_tds'], '2+ TDs', { thr: 2 }),
  player_1st_td: S(['first_td'], 'First TD', { thr: 1 }),
  player_kicking_points: S(['kicking_points'], 'Kicking points', { need: 1 }),
  player_field_goals_made: S(['field_goals_made'], 'Field goals', { need: 1 }),
};
const HOCKEY = {
  player_shots_on_goal: S(['shots_on_goal'], 'Shots on goal'),
  player_points: S(['points_nhl'], 'Points'),
  player_points_1plus: S(['points_nhl'], 'Points', { thr: 1, as: 'player_points' }),
  player_assists: S(['points_nhl', '-goals'], 'Assists'),
  player_goals: S(['goals'], 'Goals', { thr: 1 }),
  goalie_saves: S(['saves'], 'Saves', { need: 1 }),
  player_blocked_shots: S(['blocked_shots'], 'Blocked shots'),
  player_power_play_points: S(['power_play_points'], 'Power play points'),
};
const BASEBALL = {
  pitcher_strikeouts: S(['strikeouts'], 'Strikeouts', { need: 1 }),
  pitcher_outs: S(['outs'], 'Outs recorded', { need: 1 }),
  pitcher_earned_runs: S(['earned_runs'], 'Earned runs', { need: 1 }),
  pitcher_hits_allowed: S(['hits_allowed'], 'Hits allowed', { need: 1 }),
  batter_hits: S(['hits'], 'Hits', { need: 1 }),
  batter_total_bases: S(['total_bases'], 'Total bases', { need: 1 }),
  batter_home_runs: S(['home_runs'], 'Home runs', { need: 1 }),
  batter_rbis: S(['rbis'], 'RBIs', { need: 1 }),
  batter_runs: S(['runs'], 'Runs', { need: 1 }),
  batter_singles: S(['singles'], 'Singles', { need: 1 }),
  batter_doubles: S(['doubles'], 'Doubles', { need: 1 }),
  batter_walks: S(['walks'], 'Walks', { need: 1 }),
  batter_stolen_bases: S(['stolen_bases'], 'Stolen bases', { need: 1 }),
  batter_strikeouts: S(['batter_strikeouts'], 'Batter strikeouts', { need: 1 }),
  batter_hits_runs_rbis: S(['hits', 'runs', 'rbis'], 'Hits+Runs+RBIs', { need: 1 }),
};
const SOCCER = {
  player_shots: S(['shots'], 'Shots'),
  player_shots_on_target: S(['shots_on_target'], 'Shots on target'),
  player_assists: S(['assists'], 'Assists', { thr: 1 }),
  anytime_goal_scorer: S(['goals'], 'Anytime goal', { thr: 1 }),
  goalie_saves: S(['saves'], 'Saves', { need: 1 }),
};

// start = season start as MM-DD. rank = who gets box scores first when requests are tight.
export const SPORTS = {
  basketball_nba: { name: 'NBA', markets: HOOPS, start: '10-19', rank: 0 },
  football_nfl: { name: 'NFL', markets: FOOTBALL, start: '09-04', rank: 0 },
  hockey_nhl: { name: 'NHL', markets: HOCKEY, start: '10-05', rank: 1 },
  baseball_mlb: { name: 'MLB', markets: BASEBALL, start: '03-24', rank: 0 },
  basketball_wnba: { name: 'WNBA', markets: HOOPS, start: '05-01', rank: 2 },
  football_ncaaf: { name: 'CFB', markets: FOOTBALL, start: '08-20', rank: 3 },
  basketball_ncaab: { name: 'CBB', markets: HOOPS, start: '11-01', rank: 5 },
  soccer_epl: { name: 'EPL', markets: SOCCER, start: '08-01', rank: 4 },
  soccer_uefa_champions_league: { name: 'UCL', markets: SOCCER, start: '09-01', rank: 4 },
  soccer_la_liga: { name: 'La Liga', markets: SOCCER, start: '08-01', rank: 6 },
  soccer_serie_a: { name: 'Serie A', markets: SOCCER, start: '08-01', rank: 6 },
  soccer_bundesliga: { name: 'Bundesliga', markets: SOCCER, start: '08-01', rank: 6 },
  soccer_ligue_1: { name: 'Ligue 1', markets: SOCCER, start: '08-01', rank: 6 },
  soccer_mls: { name: 'MLS', markets: SOCCER, start: '02-15', rank: 6 },
};

// weight = how much the book counts toward the no-vig fair price.
export const BOOKS = {
  draftkings: { n: 'DraftKings', w: 1 }, fanduel: { n: 'FanDuel', w: 1.5 },
  betmgm: { n: 'BetMGM', w: 1 }, betrivers: { n: 'BetRivers', w: 1 },
  fanatics: { n: 'Fanatics', w: 1 }, hardrock: { n: 'Hard Rock', w: 1 },
  bovada: { n: 'Bovada', w: 1 }, betonlineag: { n: 'BetOnline', w: 1 },
  pinnacle: { n: 'Pinnacle', w: 3 }, novig: { n: 'Novig', w: 2 }, prophetx: { n: 'ProphetX', w: 2 },
};
export const DEFAULT_BOOKS = ['draftkings', 'fanduel', 'betmgm', 'betrivers', 'fanatics', 'hardrock'];

export const PRIOR_GAMES = 30;   // how many games of evidence the market price is worth
export const HALF_LIFE = 20;     // a game 20 games ago counts half as much as the last one
export const KEEP_DAYS = 45;     // how long past boards stay viewable
