import type { Camera, Quaternion, Vector3 } from 'three';

/** The opening the aircraft can use at a gate. X is metres to port of the guide line. */
export interface Opening {
  lo: number;
  hi: number;
  /** Highest line underneath. */
  top(x: number): number;
  /** Lowest line over the top. */
  over(x: number): number;
  wide: number;
}

/** Something to fly through or under: a bridge in the canyon, a pair of markers across a valley in Wales. */
export interface Gate {
  index: number;
  z: number;
  name: string;
  /** How it reads in a sentence: "steel arch bridge". */
  label: string;
  deck: number;
  /** Only for gates with a real structure to fly under. */
  room?: Opening;
}

/** The limits on the aircraft at one point. */
export interface Edges {
  lo: number;
  hi: number;
  top: number;
  floor: number;
}

/** The line and edges that guided flight follows. Only worlds flown that way have one. */
export interface Guide {
  /** Where the centre of the route is, across, at this point along it. */
  at(z: number): number;
  slope(z: number): number;
  path(z: number, out: Vector3): Vector3;
  dir(z: number, out: Vector3, step?: number): Vector3;
  /** Metres to port of the centre line. */
  across(p: Vector3): number;
  /** Clear space from the centre line to the rock. Side 0 is starboard, 1 is port. */
  room(side: 0 | 1, z: number, y: number): number;
  edges(z: number, y: number, x: number, bank: number, out: Edges): void;
  /** The furthest the aircraft may stray from the centre line. */
  reach: number;
  /** Where a run in begins. */
  start: number;
  /** Distance after which the world repeats. */
  loop: number;
}

/** The line the autopilot follows through an open world, in metres along it. */
export interface Route {
  length: number;
  /** Where a run in begins. */
  start: number;
  at(s: number, out: Vector3): Vector3;
  nearest(x: number, z: number): number;
  /** What comes after the end. */
  wrap(s: number): number;
}

/** What to aim for next, as the screen shows it. */
export interface Target {
  distance: number;
  text: string;
  /** Which way it is from the nose, in radians, clockwise. Left out when there's only one way to go. */
  bearing?: number;
}

/** The colour and strength of the sun, and of the light bounced from the sky and the ground. */
export interface Light {
  sun: number;
  sunPower: number;
  sky: number;
  ground: number;
  skyPower: number;
  /** The colour below the horizon in the jet's reflections. Left out, the jet keeps the canyon's reflections, sky and all. */
  beneath?: number;
}

/** A place to fly. Everything shared asks this instead of knowing where it is. */
export interface World {
  name: string;
  gates: Gate[];
  /** For guided flight. */
  guide?: Guide;
  /** For free flight. */
  route?: Route;
  /** For free flight: metres to the nearest edge of the map. */
  margin?(x: number, z: number): number;
  /** Left out, it's the low orange evening the canyon was made for. */
  light?: Light;
  build(progress: () => Promise<void>): Promise<void>;
  /** Show or hide everything this world put on screen. */
  show(on: boolean): void;
  /** Put the world back as it is at the start of a run in. */
  reset(): void;
  groundAt(x: number, z: number): number;
  isWater(x: number, z: number): boolean;
  /** Height that nearby shadows are centred on. */
  shadeLevel(x: number, z: number): number;
  /** 0 in full shadow, 1 in full sun. */
  sunlit(x: number, y: number, z: number): number;
  /** Metres past a gate. Negative before it. */
  past(z: number, gate: Gate): number;
  /** Metres from the aircraft forward to a gate. */
  gap(gate: Gate): number;
  overSea(): boolean;
  /** What the height reading is measured from: "river", "sea", "ground". */
  surface(): string;
  /** Height above that surface. */
  heightNow(): number;
  /** Whether "From the sea" would take you anywhere new. */
  canRestart(): boolean;
  next(): [number, Pick<Gate, 'name' | 'z' | 'deck'>];
  /** Pass true for the shorter wording used while racing. */
  target(short: boolean): Target;
  /** Where the next gate is, for the head-up display. "Gap" is how far ahead it is. */
  gatePoint(gap: number, out: Vector3): Vector3;
  /** How far the cockpit's moving map reaches, as it's written on the map. */
  mapSpan: string;
  animate(): void;
  place(camera: Camera): void;
  /** Draw the ground on the cockpit's moving map. */
  drawMap(
    q: CanvasRenderingContext2D,
    toMap: (x: number, z: number) => [number, number],
    scale: number,
    width: number,
    next: unknown,
  ): void;
}

export interface Rules {
  /** True once the jet is past the start line. */
  started(): boolean;
  laps: number;
  /** Gates in the whole run, and in one lap. */
  bridges: number;
  set: number;
  /** Gates needed before the clean flying and time bonuses count. */
  minimum: number;
  /** Target time in seconds. */
  par: number;
  /** Metres above the ground that count as low, and as very low. */
  low: [number, number];
  /** Metres from the rock that count as close. */
  rock: number;
  isTight(pass: { above: number; side: number; clear: number }): boolean;
  isFinish(gate: Pick<Gate, 'z'>, lap: number): boolean;
}

/** How this run describes what happens in it. */
export interface Words {
  gate: string;
  gates: string;
  passed(gate: Gate): string;
  missed(gate: Gate): string;
  tight(gate: Gate): string;
  sweep: string;
  /** Lines on the results card. */
  rows: { gates(n: number, of: number): string; tight: string; sweeps(n: number, of: number): string };
  /** Shown in free flight the first time a gate is missed. */
  hint: string;
  /** The button that takes you back to the start of the way in. */
  restart: string;
  title: string;
  /** Acknowledgement that has to be shown with this place, if any. */
  credit?: string;
}

/** A spoken line: its subtitle, and the recorded pieces that make it up. 0 stands for the callsign. */
export type Line = [text: (callsign: string) => string, pieces: (string | 0)[]];

export interface RadioScript {
  first: Line;
  again: Line;
  replies: Line[];
  dare: Line;
  signoff: Line[];
  clear: Line;
  homing: string[];
  /** The recording, and where each piece is in it, for the pilot and for control. */
  url: string;
  pieces: Record<string, number[]>[];
}

/** For a run whose results are compared stretch by stretch, from one marker to the next. */
export interface Stretches {
  /** The markers in order, as they read in a sentence. The first is the start line. */
  names: string[];
  /**
   * When a recorded flight reached each marker after the start line, in seconds, or null for one it cut past. The path has
   * four numbers for each step: x, y, z and bank.
   */
  crossings(path: Float32Array, step: number): (number | null)[];
}

/** One run: a world, how it is flown, and how it is scored. */
export interface Mission {
  id: string;
  name: string;
  flight: 'guided' | 'free';
  world: World;
  rules: Rules;
  pay: Record<string, number>;
  ranks: [score: number, name: string][];
  words: Words;
  stretches?: Stretches;
  radio: RadioScript;
}

export interface Pose {
  pos: Vector3;
  fwd: Vector3;
  quat: Quaternion;
}
