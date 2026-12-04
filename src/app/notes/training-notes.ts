import type { Direction } from '../app.models';

export const NOTES_KEY = 'bzf-trainer.uebungsnotizen.v1';
export const NOTE_LIMIT = 1500;

export interface HistoryStep {
  title: string;
  context: string;
  atc: string;
  station: string;
  model: string;
  rating: 'correct' | 'wrong' | null;
}
export interface RunHistory {
  id: string;
  direction: Direction;
  status: 'running' | 'completed' | 'stopped';
  steps: HistoryStep[];
}
export interface TrainingNote {
  id: string;
  runId: string;
  createdAt: string;
  step: number | null;
  text: string;
}
export interface NotesData {
  version: 1;
  runs: RunHistory[];
  notes: TrainingNote[];
}

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validStep(step: unknown): step is HistoryStep {
  return object(step) && ['title', 'context', 'atc', 'station', 'model'].every(key => typeof step[key] === 'string')
    && (step['rating'] === null || step['rating'] === 'correct' || step['rating'] === 'wrong');
}

function validRun(run: unknown): run is RunHistory {
  return object(run) && typeof run['id'] === 'string'
    && (run['direction'] === 'arrival' || run['direction'] === 'departure')
    && (run['status'] === 'running' || run['status'] === 'completed' || run['status'] === 'stopped')
    && Array.isArray(run['steps']) && run['steps'].every(validStep);
}

function validNote(note: unknown): note is TrainingNote {
  return object(note) && typeof note['id'] === 'string' && typeof note['runId'] === 'string'
    && typeof note['text'] === 'string' && typeof note['createdAt'] === 'string'
    && Number.isFinite(Date.parse(note['createdAt']))
    && (note['step'] === null || (typeof note['step'] === 'number' && Number.isInteger(note['step']) && note['step'] >= 1));
}

export function readNotes(raw: string | null): NotesData {
  if (raw === null) return { version: 1, runs: [], notes: [] };
  const value: unknown = JSON.parse(raw);
  if (object(value) && value['version'] === 1 && Array.isArray(value['runs']) && value['runs'].every(validRun)
    && Array.isArray(value['notes']) && value['notes'].every(validNote)) {
    return { version: 1, runs: value['runs'], notes: value['notes'] };
  }
  throw new Error('Unbekanntes Speicherformat für Übungsnotizen');
}

export function upsertRun(data: NotesData, run: RunHistory): NotesData {
  return { ...data, runs: [...data.runs.filter(entry => entry.id !== run.id), run] };
}

export function addTrainingNote(data: NotesData, note: TrainingNote, run: RunHistory): NotesData {
  return upsertRun({ ...data, notes: [note, ...data.notes] }, run);
}

export function removeTrainingNote(data: NotesData, id: string): NotesData {
  const notes = data.notes.filter(note => note.id !== id);
  const keep = new Set(notes.map(note => note.runId));
  return { ...data, notes, runs: data.runs.filter(run => keep.has(run.id)) };
}
