export interface NflTeam {
  code: string;
  city: string;
  name: string;
  conference: 'AFC' | 'NFC';
  primaryColor: string;
  secondaryColor: string;
}

export const NFL_TEAMS: NflTeam[] = [
  // AFC
  { code: 'BAL', city: 'Baltimore', name: 'Ravens', conference: 'AFC', primaryColor: '#241773', secondaryColor: '#9E7C0C' },
  { code: 'BUF', city: 'Buffalo', name: 'Bills', conference: 'AFC', primaryColor: '#00338D', secondaryColor: '#C60C30' },
  { code: 'CIN', city: 'Cincinnati', name: 'Bengals', conference: 'AFC', primaryColor: '#FB4F14', secondaryColor: '#000000' },
  { code: 'CLE', city: 'Cleveland', name: 'Browns', conference: 'AFC', primaryColor: '#311D00', secondaryColor: '#FF3C00' },
  { code: 'DEN', city: 'Denver', name: 'Broncos', conference: 'AFC', primaryColor: '#FB4F14', secondaryColor: '#002244' },
  { code: 'HOU', city: 'Houston', name: 'Texans', conference: 'AFC', primaryColor: '#03202F', secondaryColor: '#A71930' },
  { code: 'IND', city: 'Indianapolis', name: 'Colts', conference: 'AFC', primaryColor: '#002C5F', secondaryColor: '#A2AAAD' },
  { code: 'JAX', city: 'Jacksonville', name: 'Jaguars', conference: 'AFC', primaryColor: '#006778', secondaryColor: '#D7A22A' },
  { code: 'KC', city: 'Kansas City', name: 'Chiefs', conference: 'AFC', primaryColor: '#E31837', secondaryColor: '#FFB81C' },
  { code: 'LAC', city: 'Los Angeles', name: 'Chargers', conference: 'AFC', primaryColor: '#0080C6', secondaryColor: '#FFC20E' },
  { code: 'LV', city: 'Las Vegas', name: 'Raiders', conference: 'AFC', primaryColor: '#000000', secondaryColor: '#A5ACAF' },
  { code: 'MIA', city: 'Miami', name: 'Dolphins', conference: 'AFC', primaryColor: '#008E97', secondaryColor: '#FC4C02' },
  { code: 'NE', city: 'New England', name: 'Patriots', conference: 'AFC', primaryColor: '#002244', secondaryColor: '#C60C30' },
  { code: 'NYJ', city: 'New York', name: 'Jets', conference: 'AFC', primaryColor: '#125740', secondaryColor: '#FFFFFF' },
  { code: 'PIT', city: 'Pittsburgh', name: 'Steelers', conference: 'AFC', primaryColor: '#101820', secondaryColor: '#FFB612' },
  { code: 'TEN', city: 'Tennessee', name: 'Titans', conference: 'AFC', primaryColor: '#0C2340', secondaryColor: '#4B92DB' },
  // NFC
  { code: 'ARI', city: 'Arizona', name: 'Cardinals', conference: 'NFC', primaryColor: '#97233F', secondaryColor: '#000000' },
  { code: 'ATL', city: 'Atlanta', name: 'Falcons', conference: 'NFC', primaryColor: '#A71930', secondaryColor: '#000000' },
  { code: 'CAR', city: 'Carolina', name: 'Panthers', conference: 'NFC', primaryColor: '#0085CA', secondaryColor: '#101820' },
  { code: 'CHI', city: 'Chicago', name: 'Bears', conference: 'NFC', primaryColor: '#0B162A', secondaryColor: '#C83803' },
  { code: 'DAL', city: 'Dallas', name: 'Cowboys', conference: 'NFC', primaryColor: '#041E42', secondaryColor: '#869397' },
  { code: 'DET', city: 'Detroit', name: 'Lions', conference: 'NFC', primaryColor: '#0076B6', secondaryColor: '#B0B7BC' },
  { code: 'GB', city: 'Green Bay', name: 'Packers', conference: 'NFC', primaryColor: '#203731', secondaryColor: '#FFB612' },
  { code: 'LAR', city: 'Los Angeles', name: 'Rams', conference: 'NFC', primaryColor: '#003594', secondaryColor: '#FFA300' },
  { code: 'MIN', city: 'Minnesota', name: 'Vikings', conference: 'NFC', primaryColor: '#4F2683', secondaryColor: '#FFC62F' },
  { code: 'NO', city: 'New Orleans', name: 'Saints', conference: 'NFC', primaryColor: '#101820', secondaryColor: '#D3BC8D' },
  { code: 'NYG', city: 'New York', name: 'Giants', conference: 'NFC', primaryColor: '#0B2265', secondaryColor: '#A71930' },
  { code: 'PHI', city: 'Philadelphia', name: 'Eagles', conference: 'NFC', primaryColor: '#004C54', secondaryColor: '#A5ACAF' },
  { code: 'SEA', city: 'Seattle', name: 'Seahawks', conference: 'NFC', primaryColor: '#002244', secondaryColor: '#69BE28' },
  { code: 'SF', city: 'San Francisco', name: '49ers', conference: 'NFC', primaryColor: '#AA0000', secondaryColor: '#B3995D' },
  { code: 'TB', city: 'Tampa Bay', name: 'Buccaneers', conference: 'NFC', primaryColor: '#D50A0A', secondaryColor: '#34302B' },
  { code: 'WAS', city: 'Washington', name: 'Commanders', conference: 'NFC', primaryColor: '#5A1414', secondaryColor: '#FFB612' },
];

const TEAM_MAP = new Map<string, NflTeam>(NFL_TEAMS.map((t) => [t.code, t]));

const ESPN_TEAM_ALIASES: Record<string, string> = {
  WSH: 'WAS',
  JAC: 'JAX',
  LA: 'LAR',
};

export function normalizeEspnTeamCode(rawCode: string | null | undefined): string | null {
  if (!rawCode) return null;
  const upper = rawCode.trim().toUpperCase();
  const mapped = ESPN_TEAM_ALIASES[upper] ?? upper;
  return TEAM_MAP.has(mapped) ? mapped : null;
}

export function getTeamByCode(code: string | null | undefined): NflTeam | null {
  const normalized = normalizeEspnTeamCode(code);
  if (!normalized) return null;
  return TEAM_MAP.get(normalized) ?? null;
}

export function getTeamLogoUrl(code: string | null | undefined): string | null {
  const normalized = normalizeEspnTeamCode(code);
  if (!normalized) return null;
  const slug = normalized === 'WAS' ? 'wsh' : normalized.toLowerCase();
  return `https://a.espncdn.com/i/teamlogos/nfl/500/scoreboard/${slug}.png`;
}
