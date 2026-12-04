import type { Choice, Frame, Preset, Direction, Station, SimConfig, SimState } from '../app.models';
export const CHANNELS: Readonly<Record<Station, string>>;
export const STATIONS: Readonly<Record<Station, string>>;
export function presets(direction: Direction): Preset[];
export function start(config: SimConfig): SimState;
export function frameFor(s: SimState): Frame;
export function advance(s: SimState, requested: string): SimState;
export function normalize(text: string): string;
export function checkTransmission(text: string, frame: Frame): string[];
export function frequencyMatches(entered: string, station: Station): boolean;

export function evaluateTransmission(text: string, frame: Frame): { command: string; issues: string[] };
export function trafficResponse(text: string, frame: Frame): { choice?: Choice; issues: string[] };
