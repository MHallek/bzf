export type Lang = 'de' | 'en';
export type Direction = 'arrival' | 'departure';
export type InputMode = 'typed' | 'oral';
export type Station = 'ATIS' | 'DEL' | 'GND' | 'TWR' | 'FIS' | 'OUT';
export interface SimConfig { direction: Direction; lang: Lang; mode: InputMode; preset: string; seed: string; }
export interface Preset { id: string; label: string; description: string; }
export interface ArrivalBrief {
  callsign: string; aircraft: string; persons: number; origin: string; rules: string;
  minutes: number; point: string; side: string; sideEn: string; altitude: string; atis: string; intent: string; intentEn: string;
}
export interface Flight {
  config: SimConfig;
  brief: ArrivalBrief | null;
  profile: { name: string; point: string; first: string; side: string; sideEn: string; place: string; apron: string; taxi: string; hold: string; exit: string; altExit: string; altHold: string; runway: string; altRunway: string };
  atis: string; qnh: string; revisedQnh: string; wind: string; windSpeed: number; squawk: string;
  callsign: string; aircraft: string; altitude: string;
  plan: Record<string, boolean>;
}
export interface SimState {
  flight: Flight; node: string; station: Station; position: string; altitude: string;
  runway: string; qnh: string; squawk: string; clearance: string; pass: number;
  changed: boolean; cancelled: boolean; result: string; simSeconds: number;
}
export interface Rule { label: string; variants: string[]; count: number; }
export interface Choice { id: string; label: string; reject?: string; tx?: string; }
export interface Frame {
  kind: 'radio' | 'action' | 'tune' | 'complete'; title: string; prompt: string;
  atc?: string; atcStation?: Station; model?: string; rules?: Rule[];
  alternate?: { command: string; label: string; model: string; rules: Rule[] };
  choices?: Choice[];
  trafficRule?: Rule; targetStation?: Station; hint?: string; runwayChecks?: string[];
}
export interface LogEntry { id: number; source: 'atc' | 'pilot' | 'sim'; label: string; text: string; }
