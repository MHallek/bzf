// Personal fixed arrival brief. This is training data, not an operational route guide.
export const ECHO_ARRIVAL = Object.freeze({
  callsign: 'D-KEMH', aircraft: 'SF25C', persons: 1, origin: 'EDLC', rules: 'VFR',
  minutes: 5, point: 'Echo 1', side: 'östlich', sideEn: 'east', altitude: '1900', atis: 'X-Ray',
  intent: 'zur Landung', intentEn: 'for landing',
});

export const ECHO_DEPARTURE = Object.freeze({
  callsign: 'D-KEMH', aircraft: 'SF25C', destination: 'Siegerland', route: 'Echo', atis: 'X-Ray',
});

const edge = (from, to, via, seconds, crossing) => ({ from, to, via, seconds, ...(crossing ? { crossing } : {}) });
const ARRIVALS = {
  a3: { runway: '31R', exit: 'Alpha 3', target: 'GAT 3', via: ['Alpha', 'Echo', 'Bravo'] },
  a3Named: { runway: '31R', exit: 'Alpha 3', target: 'GAT 3', via: ['Alpha 3', 'Echo', 'Bravo'] },
  t2: { runway: '31L', exit: 'Tango 2', target: 'GAT 3', via: ['Tango 2', 'Tango', 'Bravo'], correction: ['Tango 2', 'Tango'] },
  bravo: { runway: '31L', exit: 'Bravo', target: 'GAT 3', via: ['Bravo'] },
  hangar: { runway: '31L', exit: 'Tango 2', target: 'Hangar 3', via: ['Tango 2', 'Tango'] },
};
export const ECHO_RUNWAYS = Object.freeze(['31R', '31L']);
export const DEPARTURE_APRON = 'Victor';

export function arrivalGround(runway, preferred) {
  const id = ARRIVALS[preferred]?.runway === runway ? preferred : runway === '31R' ? 'a3' : 't2';
  const data = ARRIVALS[id];
  if (data.runway !== runway) throw new Error(`Kein Kursrollweg für Landepiste ${runway}`);
  const from = `vacated:${data.exit}`, to = data.target;
  return { ...data, id, from, to, route: [edge(from, to, data.via, 25 + 15 * data.via.length)] };
}

const fromVictorViaBravo = () => edge('V', 'course:B', ['Bravo'], 40);
export function departureGround(runway, from = 'V', position = 'Alpha 1', crossingRunway = '06') {
  let hold, path;
  if (runway === '31R' && position === 'Alpha 2') {
    // The course instruction stops at the crossing of the 06/24 strip.
    // "Alpha" covers both pieces; list it once in the initial clearance.
    if (!['06', '24'].includes(crossingRunway)) throw new Error('Ungültige Bezeichnung für die Querbahn');
    hold = position;
    path = [fromVictorViaBravo(), edge('course:B', 'alpha:before', ['Alpha'], 35),
    edge('alpha:before', 'alpha:after', [], 20, { runway: crossingRunway, strip: '06/24', hold: 'Alpha' }),
    edge('alpha:after', 'hold:A2', ['Alpha'], 30)];
  } else if (runway === '31R') {
    hold = 'Alpha 1';
    path = [edge('V', 'course:T', ['Tango'], 30), edge('course:T', 'hold:A1', ['Delta', 'Alpha', 'Alpha 1'], 65)];
  } else if (runway === '31L') {
    hold = 'Charlie';
    path = [fromVictorViaBravo(), edge('course:B', 'hold:C', ['Papa', 'Charlie'], 55)];
  } else throw new Error(`Kein Kursrollweg für Startpiste ${runway}`);
  const start = path.findIndex(segment => segment.from === from);
  if (start < 0) return null;
  const route = path.slice(start);
  const index = route.findIndex(segment => segment.crossing);
  return { hold, route, crossing: index < 0 ? null : route[index], toHold: index < 0 ? route : route.slice(0, index), beyond: index < 0 ? [] : route.slice(index + 1) };
}

export const TRAFFIC = [
  { name: 'C172', wake: false }, { name: 'PA28', wake: false }, { name: 'DA40', wake: false },
  { name: 'B737', wake: true }, { name: 'A320', wake: true }, { name: 'E190', wake: true },
];
export const APPROACH = {
  base: { left: ['linken Queranflug', 'linker Queranflug', 'left base'], right: ['rechten Queranflug', 'rechter Queranflug', 'right base'] },
  downwind: { left: ['linken Gegenanflug', 'linker Gegenanflug', 'left downwind'], right: ['rechten Gegenanflug', 'rechter Gegenanflug', 'right downwind'] },
  direct: { left: ['geraden Endanflug', 'gerader Endanflug', 'straight-in final'], right: ['geraden Endanflug', 'gerader Endanflug', 'straight-in final'] },
};
