// config.js — every tunable constant for Cliffside Circuit in one place:
// playfield size, car physics, track shape, colours, rivals and scoring.
// Nothing here reads the network or the DOM; render and physics import it.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2600;
export const WORLD_H = 1700;

export const TRACK_WIDTH = 116;
export const TRACK_HALF = TRACK_WIDTH / 2;
export const RUNOFF = 150; // wall band beyond the asphalt edge
export const TOTAL_LAPS = 3;
export const KMH_PER_PX = 0.55; // displayed km/h per px/s of car speed
export const CAR_RADIUS = 24;

export const PLAYER_ACCEL = 310;
export const PLAYER_BRAKE = 460;
export const PLAYER_REVERSE_MAX = 130;
export const PLAYER_TOP_SPEED = 400;
export const PLAYER_TOP_BOOST = 545;
export const PLAYER_TURN = 2.9; // radians per second at full lock, low speed
export const PLAYER_GRIP = 3.4; // lateral velocity damping per second
export const OFFTRACK_FACTOR = 0.45; // top-speed multiplier on grass/sand
export const BOOST_DURATION = 2.0;
export const BOOST_EXTRA = 150;
export const BOOST_PAD_RECHARGE = 5.0;
export const BOOST_PAD_FRACTIONS = [0.06, 0.45, 0.8];

export const PLAYER_COLOR = '#ff7a1a';
export const CAMERA_ZOOM = 0.92;
export const RIVALS = [
  { name: 'Mara', color: '#2f7bff', pace: 322, corner: 0.86, wobble: 0.9, straight: 1.0 },
  { name: 'Iko', color: '#22b573', pace: 306, corner: 0.93, wobble: 0.6, straight: 0.97 },
  { name: 'Sera', color: '#9b59d0', pace: 338, corner: 0.8, wobble: 1.25, straight: 1.06 },
];

export const COLORS = {
  asphalt: '#3d414d',
  asphaltWarm: '#46413c',
  edgeLine: '#e8e6df',
  kerbRed: '#d23b2e',
  kerbWhite: '#f2efe6',
  grass: '#5d8a4a',
  grassDark: '#4f7a3e',
  sand: '#d9b96a',
  sea: '#1e6fa8',
  seaDeep: '#14608f',
  seaSparkle: '#bfe6ff',
  cliff: '#8a6f52',
  cliffDark: '#6f563d',
  palm: '#2f7a3d',
  palmDark: '#256b32',
  palmTrunk: '#7a5a38',
  hud: '#ffffff',
  hudDim: 'rgba(255,255,255,0.78)',
  panel: 'rgba(10,16,28,0.8)',
  boost: '#19d3ff',
  boostDim: 'rgba(25,211,255,0.35)',
  gold: '#ffd34d',
  red: '#ff5340',
};
