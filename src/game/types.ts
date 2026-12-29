export interface TeamConfig {
  id: string;
  name: string;
  shortName: string;
  flag: string;
  primaryColor: number;
  secondaryColor: number;
  accentColor: number;
  helmetColor: number;
  padColor: number;
  cssPrimary: string;
  cssAccent: string;
  bowlingSkill: number;
  battingSkill: number;
  roster: string[];
}

export const TEAMS: TeamConfig[] = [
  {
    id: 'IND',
    name: 'India',
    shortName: 'IND',
    flag: '🇮🇳',
    primaryColor: 0x1254c4,
    secondaryColor: 0xff7a1a,
    accentColor: 0x38bdf8,
    helmetColor: 0x0b2e6f,
    padColor: 0x1254c4,
    cssPrimary: '#1d6ce8',
    cssAccent: '#ff8a2b',
    bowlingSkill: 0.88,
    battingSkill: 0.92,
    roster: ['V. Sharma', 'R. Verma', 'S. Iyer', 'H. Patel', 'K. Yadav', 'J. Singh'],
  },
  {
    id: 'PAK',
    name: 'Pakistan',
    shortName: 'PAK',
    flag: '🇵🇰',
    primaryColor: 0x0c6e3b,
    secondaryColor: 0xa3e635,
    accentColor: 0xfacc15,
    helmetColor: 0x064324,
    padColor: 0x0c6e3b,
    cssPrimary: '#129450',
    cssAccent: '#a3e635',
    bowlingSkill: 0.91,
    battingSkill: 0.85,
    roster: ['B. Azam', 'M. Rizwan', 'F. Zaman', 'S. Afridi', 'H. Rauf', 'S. Khan'],
  },
  {
    id: 'AUS',
    name: 'Australia',
    shortName: 'AUS',
    flag: '🇦🇺',
    primaryColor: 0xf0b400,
    secondaryColor: 0x0d5c3a,
    accentColor: 0x15803d,
    helmetColor: 0x083b24,
    padColor: 0x0d5c3a,
    cssPrimary: '#f0b400',
    cssAccent: '#16a34a',
    bowlingSkill: 0.9,
    battingSkill: 0.91,
    roster: ['T. Head', 'S. Smith', 'G. Maxwell', 'P. Cummins', 'M. Starc', 'A. Zampa'],
  },
  {
    id: 'ENG',
    name: 'England',
    shortName: 'ENG',
    flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    primaryColor: 0x0f2c64,
    secondaryColor: 0xdc2626,
    accentColor: 0xef4444,
    helmetColor: 0x091c42,
    padColor: 0x173d82,
    cssPrimary: '#1d4ed8',
    cssAccent: '#ef4444',
    bowlingSkill: 0.86,
    battingSkill: 0.9,
    roster: ['J. Buttler', 'J. Root', 'B. Stokes', 'H. Brook', 'J. Archer', 'M. Wood'],
  },
  {
    id: 'SA',
    name: 'South Africa',
    shortName: 'SA',
    flag: '🇿🇦',
    primaryColor: 0x0e6b43,
    secondaryColor: 0xfacc15,
    accentColor: 0xeab308,
    helmetColor: 0x064027,
    padColor: 0x0e6b43,
    cssPrimary: '#108956',
    cssAccent: '#facc15',
    bowlingSkill: 0.89,
    battingSkill: 0.87,
    roster: ['Q. de Kock', 'A. Markram', 'H. Klaasen', 'D. Miller', 'K. Rabada', 'A. Nortje'],
  },
  {
    id: 'NZ',
    name: 'New Zealand',
    shortName: 'NZ',
    flag: '🇳🇿',
    primaryColor: 0x1f2937,
    secondaryColor: 0x94a3b8,
    accentColor: 0xe2e8f0,
    helmetColor: 0x111827,
    padColor: 0x1f2937,
    cssPrimary: '#334155',
    cssAccent: '#cbd5e1',
    bowlingSkill: 0.87,
    battingSkill: 0.86,
    roster: ['K. Williamson', 'D. Conway', 'G. Phillips', 'D. Mitchell', 'T. Boult', 'L. Ferguson'],
  },
  {
    id: 'WI',
    name: 'West Indies',
    shortName: 'WI',
    flag: '🌴',
    primaryColor: 0x7f1d1d,
    secondaryColor: 0xfacc15,
    accentColor: 0xfbbf24,
    helmetColor: 0x4c0f0f,
    padColor: 0x7f1d1d,
    cssPrimary: '#991b1b',
    cssAccent: '#fbbf24',
    bowlingSkill: 0.83,
    battingSkill: 0.89,
    roster: ['N. Pooran', 'A. Russell', 'S. Hetmyer', 'R. Powell', 'A. Joseph', 'G. Motie'],
  },
  {
    id: 'SL',
    name: 'Sri Lanka',
    shortName: 'SL',
    flag: '🇱🇰',
    primaryColor: 0x1e3a8a,
    secondaryColor: 0xeab308,
    accentColor: 0xf59e0b,
    helmetColor: 0x102257,
    padColor: 0x1e3a8a,
    cssPrimary: '#2563eb',
    cssAccent: '#f59e0b',
    bowlingSkill: 0.84,
    battingSkill: 0.83,
    roster: ['K. Mendis', 'P. Nissanka', 'C. Asalanka', 'W. Hasaranga', 'M. Pathirana', 'M. Theekshana'],
  },
];

export type MatchFormat = 1 | 2 | 5;
export type GameMode = 'match' | 'chase' | 'super_over';
export type TimeOfDay = 'night' | 'sunset' | 'day';
export type CameraAngle = 'broadcast' | 'pro' | 'aerial';

export type DeliveryType = 'fast' | 'swing' | 'spin' | 'yorker' | 'bouncer';
export type ShotIntent = 'attack' | 'loft' | 'defend';
export type ScreenMode = 'menu' | 'teams' | 'playing' | 'innings_break' | 'match_over';

export type BallEvent = '0' | '1' | '2' | '3' | '4' | '6' | 'W' | 'WD' | 'NB';

export type PlayPhase =
  | 'pre_ball'       // Ready to bowl (player sets target if bowling, or clicks bowl/auto-run-up if batting)
  | 'bowler_runup'   // Bowler running in, timing bar active for bowling
  | 'ball_in_air'    // Delivery travelling toward batsman, timing bar active for batting
  | 'ball_hit'       // Ball hit into outfield, camera tracks, fielder chases, run prompt active
  | 'ball_returning' // Fielder throwing ball back toward stumps
  | 'celebration'    // Short pause showing banner (4/6/OUT/Dot)
  | 'innings_end'    // End of 1st innings
  | 'match_end';     // End of match

export interface BallOutcomeBanner {
  label: string;
  sublabel: string;
  tone: 'gold' | 'green' | 'red' | 'blue' | 'neutral';
  id: number;
}

export interface CareerStats {
  matchesPlayed: number;
  matchesWon: number;
  highScore: number;
  totalRuns: number;
  totalSixes: number;
  totalFours: number;
  totalWickets: number;
}

export interface MatchSummary {
  won: boolean;
  tied: boolean;
  playerTeam: TeamConfig;
  opponentTeam: TeamConfig;
  playerRuns: number;
  playerWickets: number;
  playerOvers: string;
  opponentRuns: number;
  opponentWickets: number;
  opponentOvers: string;
  fours: number;
  sixes: number;
  bestShotSpeed: number;
  resultText: string;
  playerOfMatch: string;
}

export interface HudSnapshot {
  screen: ScreenMode;
  phase: PlayPhase;
  role: 'batting' | 'bowling';
  innings: 1 | 2;
  playerTeam: TeamConfig;
  opponentTeam: TeamConfig;
  battingTeam: TeamConfig;
  bowlingTeam: TeamConfig;
  runs: number;
  wickets: number;
  maxWickets: number;
  legalBalls: number;
  totalBalls: number;
  oversText: string;
  target: number | null;
  requiredText: string;
  runRate: string;
  thisOver: BallEvent[];
  commentary: string;
  timingValue: number; // 0..1
  timingActive: boolean;
  timingZoneStart: number; // 0..1
  timingZoneEnd: number;   // 0..1
  shotIntent: ShotIntent;
  shotAimAngle: number;
  deliveryType: DeliveryType;
  selectedDeliveryLabel: string;
  ballSpeedKmh: number;
  canRun: boolean;
  isRunning: boolean;
  pendingRuns: number;
  strikerName: string;
  nonStrikerName: string;
  bowlerName: string;
  strikerRuns: number;
  strikerBalls: number;
  fours: number;
  sixes: number;
  banner: BallOutcomeBanner | null;
  summary: MatchSummary | null;
  firstInningsScore: { team: TeamConfig; runs: number; wickets: number; overs: string } | null;
  shotDirLabel: string;
  muted: boolean;
  cameraAngle: CameraAngle;
  timeOfDay: TimeOfDay;
}
