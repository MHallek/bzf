// Pure, deterministic rules engine. The UI never advances to a phase by index.
import {
  APPROACH,
  ECHO_ARRIVAL,
  ECHO_DEPARTURE,
  ECHO_RUNWAYS,
  TRAFFIC,
  DEPARTURE_APRON,
  arrivalGround,
  departureGround,
} from './training-data.mjs';

export const CHANNELS = Object.freeze({
  ATIS: '132.130',
  DEL: '121.855',
  GND: '121.730',
  TWR: '124.980',
  FIS: '129.875',
  OUT: '',
});
export const STATIONS = Object.freeze({
  ATIS: 'ATIS',
  DEL: 'Delivery',
  GND: 'Rollkontrolle',
  TWR: 'Turm',
  FIS: 'Langen Information',
  OUT: 'Frequenz verlassen',
});
const common = [
  [
    'random',
    'Zufall',
    'Die Lage wird aus dem Übungscode erzeugt. Ereignisse bleiben bis zum Auftreten verborgen.',
  ],
  ['standard', 'Standardablauf', 'Ein vollständiger Funkablauf ohne Sonderereignis.'],
  [
    'busy',
    'Verkehr und Verzögerung',
    'Verkehr verändert die Freigaben und kann Wartezeit auslösen.',
  ],
  ['runway', 'Pistenänderung', 'Eine neue Zuweisung ersetzt die bisherige Piste oder Rollroute.'],
  [
    'svfr',
    'Sonder-VFR',
    'Sonder-VFR anfragen, auf Freigabe warten und sie von Start- bzw. Landefreigabe unterscheiden.',
  ],
];
const arrival = [
  [
    'go-around',
    'Durchstarten auf Anweisung',
    'Der Turm lässt den ersten Anflug abbrechen; danach folgt ein neuer Anflug.',
  ],
  [
    'late-go-around',
    'Spätes Durchstarten',
    'Nach der Landefreigabe ändert sich die Lage auf der Piste.',
  ],
  [
    'unstable',
    'Durchstarten aus eigener Entscheidung',
    'Der Endanflug wird instabil; die Landung ist im Simulator gesperrt.',
  ],
  [
    'sequencing',
    'Anflug mit Verkehr voraus',
    'Melde Sichtkontakt oder warte, bis der Turm dich neu einweist.',
  ],
  [
    'occupied',
    'Piste noch belegt',
    'Die Landefreigabe hängt davon ab, wann der Verkehr die Piste geräumt hat.',
  ],
  [
    'reroute',
    'Anweisung nicht möglich',
    'Melde, wenn du den angeforderten Direktanflug nicht annehmen kannst; der Turm weist dich neu ein.',
  ],
];
const departure = [
  [
    'crossing',
    'Pistenüberquerung',
    'Je nach Rollweg sind eine oder zwei separate Überquerungsfreigaben erforderlich.',
  ],
  [
    'conditional',
    'Bedingtes Aufrollen',
    'Der Sichtkontakt und das Passieren des Verkehrs sind zwei getrennte Bedingungen.',
  ],
  [
    'cancel',
    'Startfreigabe aufgehoben',
    'Vor dem Startlauf widerruft der Turm die Freigabe; es folgt eine neue Freigabe.',
  ],
  [
    'reject',
    'Startabbruch im Startlauf',
    'Der Turm weist im laufenden Startlauf das sofortige Anhalten an.',
  ],
];
export function presets(direction) {
  return [...common, ...(direction === 'arrival' ? arrival : departure)].map(
    ([id, label, description]) => ({ id, label, description }),
  );
}
// The brief stays fixed except for the seeded information letter.
const RADIO_NAME = [
  'Alfa',
  'Bravo',
  'Charlie',
  'Delta',
  'Echo',
  'Foxtrot',
  'Golf',
  'Hotel',
  'India',
  'Juliett',
  'Kilo',
  'Lima',
  'Mike',
  'November',
  'Oscar',
  'Papa',
  'Quebec',
  'Romeo',
  'Sierra',
  'Tango',
  'Uniform',
  'Victor',
  'Whiskey',
  'X-Ray',
  'Yankee',
  'Zulu',
];
const SQUAWKS = ['4165', '4621', '5234', '6412', '7036', '4152', '5361', '6243'];
const RUNWAYS = ['06', '24', '13L', '13R', '31L', '31R'];
const routeSeconds = (route) => route.reduce((sum, edge) => sum + edge.seconds, 0);
const routeNames = (route) =>
  route.flatMap((edge) => edge.via).filter((name, i, names) => i === 0 || name !== names[i - 1]);
const arrivalPlan = (s) => arrivalGround(s.runway, s.flight.events.arrivalTaxi[s.runway]);
const departurePlan = (s, runway = s.runway, from = DEPARTURE_APRON) =>
  departureGround(runway, from, s.flight.events.departureTaxiVariant);
const crossingLegAt = (s, plan) => plan?.crossings[s.crossingIndex ?? 0];
const departurePoint = (s) => s.flight.profile.last;
// Keep the Echo exit fixed; only exercise this optional turn on the 31 headings.
const departureRightTurn = (s) => s.flight.events.askRightTurn && /^31[LR]$/.test(s.runway);
const arrivingDirect = (s) => s.flight.events.entryMode !== 'route';
const reportsEchoTwoOnDeparture = (s) => s.flight.events.departureEchoTwo;
const hasGoCircuit = (s) => s.flight.events.goCircuit && ['aGo', 'aGoLate'].includes(s.node);
const hasRepeat = (s) => s.flight.events.repeatAt === s.node && !s.repeated;
const canBundleGround = (s) =>
  s.flight.events.groundWithLanding &&
  !(s.pass === 1 && (s.flight.plan.late || s.flight.plan.unstable));
const isArrival = (s) => s.flight.config.direction === 'arrival';
const t = (s, de, en) => (s.flight.config.lang === 'en' ? en : de);
function seeded(key) {
  let n = 2166136261;
  for (const c of key) {
    n ^= c.charCodeAt(0);
    n = Math.imul(n, 16777619);
  }
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let x = Math.imul(n ^ (n >>> 15), 1 | n);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export function start(config) {
  const rng = seeded(`${config.seed}|${config.direction}|${config.preset}`);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  const chance = (p) => rng() < p;
  const arriving = config.direction === 'arrival';
  const atis =
    RADIO_NAME[Math.floor(seeded(`${config.seed}|${config.direction}|atis`)() * RADIO_NAME.length)];
  const brief = arriving ? { ...ECHO_ARRIVAL, atis } : null;
  const p = config.preset,
    rand = p === 'random';
  const change = p === 'runway' || (rand && chance(0.2));
  let runway, altRunway;
  if (arriving) {
    runway = chance(0.66) ? '31R' : '31L';
    altRunway = ECHO_RUNWAYS.find((r) => r !== runway);
  } else {
    runway =
      p === 'crossing'
        ? pick(['31L', '31R', '06', '24'])
        : pick(['31R', '31R', '31R', '31R', '31R', '31L', '31L', '13L', '13R', '06', '24']);
    const parallel = { '31R': '31L', '31L': '31R', '13L': '13R', '13R': '13L' }[runway];
    altRunway = parallel ?? pick(['31R', '31L', '13L', '13R']);
  }
  const profile = {
    ...(arriving
      ? {
          name: 'Echo',
          point: brief.point,
          first: brief.point,
          last: 'Echo 2',
          side: brief.side,
          sideEn: brief.sideEn,
          place: brief.origin,
        }
      : {
          name: ECHO_DEPARTURE.route,
          first: 'Echo 2',
          last: 'Echo 1',
          place: '',
          apron: DEPARTURE_APRON,
        }),
    runway,
    altRunway,
    heading: Number(runway.slice(0, 2)) * 10,
  };
  const { callsign, aircraft } = brief ?? ECHO_DEPARTURE;
  const qnh = 1002 + Math.floor(rng() * 22),
    qDelta = pick([-2, -1, 1, 2]);
  const wind = String((profile.heading + pick([-20, -10, 0, 10, 20]) + 360) % 360).padStart(3, '0'),
    windSpeed = 5 + Math.floor(rng() * 9);
  const squawk = pick(SQUAWKS);
  const altitude = arriving ? brief.altitude : pick(['1800', '2000']);
  const traffic = ['busy', 'conditional', 'sequencing'].includes(p) || (rand && chance(0.59));
  const go = arriving && rand && chance(0.27);
  const abort = !arriving && rand && chance(0.16);
  const later = (go || abort) && chance(0.42);
  const plan = {
    // In these BZF exercises the reported aircraft is explicitly visible to the pilot.
    traffic,
    visible: true,
    delay: p === 'busy' || p === 'svfr' || (rand && chance(0.26)),
    change,
    svfr: p === 'svfr' || (rand && chance(0.13)),
    go: p === 'go-around' || (go && !later),
    late: p === 'late-go-around' || (go && later),
    unstable: p === 'unstable' || (arriving && rand && !go && chance(0.1)),
    abort: p === 'reject' || (abort && later),
    cancel: p === 'cancel' || (abort && !later),
    explicitLineup: !arriving && (p === 'conditional' || traffic || (rand && chance(0.32))),
    right: chance(0.48),
  };

  const target = pick(TRAFFIC),
    groundTarget = pick(TRAFFIC);
  const altHeading = Number(profile.altRunway.slice(0, 2)) * 10;
  const revisedWind = String((altHeading + pick([-10, 0, 10]) + 360) % 360).padStart(3, '0');
  const headingDifference = Math.abs(profile.heading - altHeading);
  const changesWindSector = Math.min(headingDifference, 360 - headingDifference) > 60;
  // Illustrative simulator timings, not ATC separation or wake turbulence minima.
  const visibilityCeiling =
    plan.svfr && !arriving
      ? { visibility: 3000, ceiling: 1300, ctrAltitude: '1200' }
      : plan.svfr && arriving
        ? { visibility: 3000, ceiling: 1800, ctrAltitude: '1500' }
        : null;
  const events = {
    air: {
      ...target,
      bearing: pick([9, 10, 11, 1, 2, 3]),
      miles: pick([2, 3, 4]),
      fromLeft: chance(0.5),
      height: pick([300, 400, 500]),
      above: chance(0.5),
    },
    ground: { ...groundTarget, miles: pick([2, 3, 4]) },
    entrySeconds: p === 'busy' || p === 'svfr' || (rand && plan.delay) ? pick([30, 45, 60, 75]) : 0,
    spacingSeconds: pick([25, 40, 55]),
    groundSeconds: pick([30, 45, 60]),
    groundRollout: groundTarget.wake ? 75 : 45,
    groundPassDistance: pick([0.3, 0.5, 0.7]),
    airRollout: target.wake ? 65 : 40,
    releaseBuffer: groundTarget.wake ? 90 : 15,
    lateGroundHandoff: chance(0.5),
    incursionAfter: pick([8, 14, 20]),
    takeoffPrepareSeconds: pick([12, 16, 20]),
    hazardOffset: pick([4, 6, 8]),
    towerSeesGroundTraffic: p === 'conditional' || chance(0.86),
    runwaySeconds:
      p === 'occupied'
        ? pick([15, 30, 45, 60])
        : p === 'busy' || (rand && chance(0.33))
          ? pick([15, 30, 45, 60])
          : 0,
    runwayCause: pick(['departing', 'landing', 'inspection']),
    approach:
      p === 'reroute'
        ? 'direct'
        : rand || p === 'sequencing'
          ? pick(['base', 'downwind', 'direct'])
          : 'base',
    sequenceTraffic: p === 'sequencing' || (rand && chance(0.48)),
    echoTwo: p === 'sequencing' || (rand && chance(0.5)),
    unable: p === 'reroute' || (rand && chance(0.22)),
    runwayLead: p === 'occupied' ? pick([0, 10]) : pick([0, 10, 20, 35]),
    negativeContact: false,
    wx: visibilityCeiling,
    svfrDelay: plan.svfr && plan.delay ? pick([30, 45, 60]) : 0,
    radioBusySeconds: arriving && (p === 'busy' || (rand && chance(0.16))) ? pick([10, 15, 20]) : 0,
    crossingWindow:
      !arriving && chance(0.75)
        ? { lead: pick([15, 30, 45]), duration: pick([25, 40, 55, 70]) }
        : null,
  };
  // Illustrative world events; neither depends on the score or on a radio response.
  events.air.contactAfter = arriving ? pick([15, 25, 35, 50, 70, 0]) : 0;
  Object.assign(events, {
    goCircuit: arriving && rand && !plan.svfr && chance(0.44),
    entryMode:
      arriving && rand && !plan.svfr && !events.entrySeconds
        ? pick(['route', 'route', 'direct', 'direct', 'heading'])
        : 'route',
    ident: arriving && rand ? pick(['', '', '', 'code', 'only']) : '',
    placeQuestion: arriving && rand && chance(0.27),
    orbit: arriving && rand && !plan.svfr && chance(0.23),
    conditionalPattern: arriving && rand && chance(0.42),
    reportBase: arriving && rand && chance(0.5),
    finalReminder: arriving && rand && chance(0.45),
    groundWithLanding: arriving && rand && chance(0.37),
    groundStandby: rand && chance(0.22),
    monitorTower: !arriving && rand && !plan.svfr && chance(0.44),
    amendTaxi: rand && chance(0.23),
    departInstructions: !arriving && rand && !plan.svfr && chance(0.37),
    birds: !arriving && rand && chance(0.17),
    repeatAt: rand && chance(0.16) ? (arriving ? 'aEntry' : 'dTakeoff') : '',
    crossConditional: !arriving && rand && plan.visible && chance(0.48),
    offerRunway: !arriving && rand && chance(0.36),
    departSquawk: !arriving && rand && chance(0.4),
    arrivalTaxi: arriving
      ? {
          '31R': pick(['a3', 'a3', 'a3Named']),
          '31L': pick(['t2', 't2', 't2', 'bravo', 'bravo', 'hangar', 'papa']),
        }
      : null,
  });
  if (events.entryMode === 'heading') events.entryHeading = '280'; // Approximate chart track between E1 and E2; illustrative exercise only.
  events.towerSeesAirTraffic = arriving && chance(0.88);
  if (arriving && rand && !events.sequenceTraffic && chance(0.22))
    events.air = { ...events.air, name: 'Hubschrauber', wake: false, bearing: 12 };
  events.monitorFIS = !arriving && rand && chance(0.3);
  if (!arriving) {
    events.departureTaxiVariant =
      p === 'crossing' || ((rand || p === 'runway') && chance(0.42)) ? 'alpha' : 'standard';
    events.nextCrossingWindow = chance(0.7)
      ? { lead: pick([15, 30, 45]), duration: pick([25, 40, 55, 70]) }
      : null;
    events.nextCrossingTraffic = pick(TRAFFIC);
  }
  if (arriving && events.arrivalTaxi['31L'] === 'papa' && chance(0.75))
    events.crossingWindow = { lead: pick([15, 30, 45]), duration: pick([25, 40, 55, 70]) };
  // Independent draws keep the previously generated weather and routes unchanged.
  const variation = seeded(`${config.seed}|${config.direction}|${config.preset}|radio-variations`);
  events.entryWithPattern =
    arriving &&
    (rand || p === 'svfr') &&
    events.entryMode === 'route' &&
    !plan.change &&
    !plan.traffic &&
    !events.orbit &&
    !events.placeQuestion &&
    events.approach !== 'direct' &&
    variation() < 0.55;
  events.turnReport = arriving && rand && variation() < 0.43;
  events.crossTrafficMovement = [0, 1].map(() => (variation() < 0.45 ? 'departing' : 'landing'));
  events.svfrProfile =
    !arriving && plan.svfr && variation() < 0.38
      ? {
          straightSeconds: 30 + Math.floor(variation() * 2) * 15,
          turnAltitude: 900 + Math.floor(variation() * 2) * 100,
          minAtPoint: 1100,
          maxAtPoint: Number(visibilityCeiling.ctrAltitude),
        }
      : null;
  events.askRightTurn =
    !arriving && rand && !plan.svfr && seeded(`${config.seed}|departure|echo-right-turn`)() < 0.12;
  // Independent draw: at most one optional inquiry in a random run.
  const inquiryDraw = seeded(`${config.seed}|${config.direction}|${p}|status-query`)();
  events.inquiry = !rand
    ? null
    : arriving
      ? inquiryDraw < 0.34
        ? 'air-position'
        : null
      : !plan.svfr && inquiryDraw < 0.32
        ? 'heading'
        : null;
  // Echo 1 is the standard report on the Echo route. Flying over Echo 2 alone
  // does not trigger a call; only the Tower's explicit order in this exercise does.
  events.departureEchoTwo =
    !arriving &&
    (!!events.svfrProfile || (rand && seeded(`${config.seed}|departure|echo-2-report`)() < 0.33));
  // Draw the simulated UTC weather observation time without changing weather or routes.
  const metSlot = Math.floor(
    seeded(`${config.seed}|${config.direction}|${p}|met-report-utc`)() * 48,
  );
  const metReportUtc = `${String(Math.floor(metSlot / 2)).padStart(2, '0')}${metSlot % 2 === 0 ? '20' : '50'}`;
  const flight = {
    config: { ...config },
    profile,
    brief,
    events,
    callsign,
    aircraft,
    atis,
    metReportUtc,
    qnh: String(qnh),
    revisedQnh: String(qnh + qDelta),
    revisedWind: changesWindSector ? revisedWind : wind,
    wind,
    windSpeed,
    squawk,
    altitude: visibilityCeiling?.ctrAltitude ?? altitude,
    plan,
  };
  return {
    flight,
    node: 'atis',
    station: 'ATIS',
    position: brief
      ? `${brief.minutes} Minuten ${brief.side} von ${brief.point} · außerhalb der Kontrollzone`
      : `Position ${profile.apron}`,
    altitude: brief?.altitude ?? '',
    runway: profile.runway,
    qnh: '',
    squawk: '7000',
    clearance: 'Keine',
    pass: 1,
    changed: false,
    cancelled: false,
    result: '',
    groundNode: arriving ? null : DEPARTURE_APRON,
    crossingIndex: 0,
    crossingTraffic: null,
    stripTraffic: {},
    simSeconds: 0,
    waitUntil: 0,
    decisionAt: 0,
    rerouted: false,
    sequence: false,
    trafficPassAt: 0,
    runwayFreeAt: 0,
    followingUntil: 0,
    arrivalTrafficThresholdAt: 0,
    arrivalTrafficVacatedAt: 0,
    arrivalSightAt: 0,
    localRunwayClearsAt: 0,
    incursionAt: 0,
    takeoffRollAt: 0,
    takeoffHazardAt: 0,
  };
}
const WORD_NUM = {
  null: '0',
  zero: '0',
  eins: '1',
  ein: '1',
  one: '1',
  zwei: '2',
  zwo: '2',
  two: '2',
  drei: '3',
  three: '3',
  tree: '3',
  vier: '4',
  four: '4',
  fower: '4',
  fünf: '5',
  funf: '5',
  fuenf: '5',
  five: '5',
  fife: '5',
  sechs: '6',
  six: '6',
  sieben: '7',
  seven: '7',
  acht: '8',
  eight: '8',
  ait: '8',
  neun: '9',
  nine: '9',
  niner: '9',
};
const rxEscape = (ch) => ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Decode only the identifiers used by the training brief. Do not turn a standalone
// Echo (reporting route / ATIS / taxiway) or other radio name into a single letter.
const spelledCode = (code, serial = '') => {
  const parts = code
    .toLowerCase()
    .match(/[a-z]|\d+/g)
    .map((part) => {
      if (/^\d/.test(part)) return serial ? `(?:${part}|${serial})` : part;
      const word = RADIO_NAME[part.charCodeAt(0) - 97].toLowerCase().replace('-', '');
      return `(?:${part}|${word}${part === 'f' ? '|foxtrott' : ''})`;
    });
  return [new RegExp(`\\b${parts.join(' *')}\\b`, 'g'), code.toLowerCase().replaceAll('-', '')];
};
const BRIEF_CODES = [
  spelledCode(ECHO_ARRIVAL.origin),
  spelledCode(ECHO_ARRIVAL.aircraft, '2 *5|fuenfundzwanzig|funfundzwanzig|twenty 5'),
  spelledCode(ECHO_ARRIVAL.callsign),
  spelledCode(ECHO_ARRIVAL.rules),
];
export function normalize(text) {
  let value = String(text)
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/ü/g, 'ue')
    .replace(/ö/g, 'oe')
    .replace(/ä/g, 'ae')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '');
  value = value
    .replace(/\b([a-z])\s*[-–]\s*([a-z]{2,4})\b/g, '$1$2')
    .replace(/\b(\d{1,3})[.,](\d{3})(?![a-z0-9])/g, '$1$2')
    .replace(/\bx[\s-]*ray\b/g, 'xray')
    .replace(/\b(?:alpha|alfa)\b/g, 'alfa')
    .replace(/[,.!?;:]+/g, ' | ')
    .replace(/[^a-z0-9|]+/g, ' ')
    .trim();
  value = value
    .split(' ')
    .map((w) => (Object.hasOwn(WORD_NUM, w) ? WORD_NUM[w] : w))
    .join(' ')
    .replace(
      /\b([1-9])\s*(?:tausend|thousand)(?:\s+(?:and\s+|und\s+)?([1-9])\s*(?:hundert|hundred))?\b/g,
      (_, a, b) => `${a}${b || '0'}00`,
    )
    .replace(/\b([1-9])\s*(?:hundert|hundred)\b/g, '$100')
    .replace(/\b(?:komma|decimal)\b/g, ' ')
    .replace(/\b\d\b(?:\s+\d\b)+/g, (m) => m.replace(/\s+/g, ''))
    .replace(/ +/g, ' ');
  for (const [pattern, code] of BRIEF_CODES) value = value.replace(pattern, code);
  return value.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();
}
const has = (clean, item) => ` ${clean} `.includes(` ${normalize(item)} `);
const countPattern = (clean, item) => {
  const term = normalize(item);
  if (!term) return 0;
  return [...clean.matchAll(new RegExp(`(?<![a-z0-9])${rxEscape(term)}(?![a-z0-9])`, 'g'))].length;
};
export function checkTransmission(text, frame) {
  const clean = normalize(text);
  const issues = [];
  if (!clean) return ['Kein Funkspruch eingegeben'];
  for (const rule of frame.rules || []) {
    const max = Math.max(0, ...rule.variants.map((v) => countPattern(clean, v)));
    if (max < rule.count) issues.push(rule.label);
  }
  if (frame.runwayChecks?.length) {
    const mentioned = RUNWAYS.filter((r) => runwayVariants(r).some((v) => has(clean, v)));
    if (mentioned.some((r) => !frame.runwayChecks.includes(r)))
      issues.push('Widersprüchliche Pistenangabe');
  }
  if (
    /\b(?:keine? (?:start|lande|einflug)freigabe|nicht (?:zur landung freigegeben|zum start freigegeben)|not cleared (?:to land|for take off)|no (?:take off|landing) clearance)\b/.test(
      clean,
    ) &&
    (frame.rules || []).some((x) =>
      ['Startfreigabe', 'Landefreigabe', 'Einflugfreigabe'].includes(x.label),
    )
  )
    issues.push('Freigabe und Verneinung widersprechen sich');
  return [...new Set(issues)];
}
export function evaluateTransmission(text, frame) {
  const clean = normalize(text);
  const alternate =
    frame.alternate &&
    /\b(?:vfr|edlc|atis|info(?:rmation)?|landung|landing|sf25c|echo)\b/.test(clean)
      ? frame.alternate
      : null;
  return {
    command: alternate?.command ?? 'send',
    issues: checkTransmission(text, alternate ? { ...frame, rules: alternate.rules } : frame),
  };
}
export function trafficResponse(text, frame) {
  const clean = normalize(text);
  if (!frame.trafficRule) return { issues: ['Keine Verkehrsmeldung erwartet'] };
  const issues = checkTransmission(text, { rules: [frame.trafficRule] });
  const negative = [
    'nicht in sicht',
    'halte ausschau',
    'kein kontakt',
    'no contact',
    'negative contact',
    'looking out',
    'traffic not in sight',
    'traffic not sighted',
  ].some((v) => has(clean, v));
  const positive = ['in sicht', 'in sight', 'traffic sighted'].some((v) => has(clean, v));
  const choice = frame.choices?.find(
    (c) => c.id === (negative ? 'looking' : positive ? 'seen' : ''),
  );
  if (!choice) issues.push('Sichtkontakt eindeutig melden oder Ausschau bestätigen');
  return { choice, issues };
}
export function frequencyMatches(entered, station) {
  const compact = String(entered).trim().replace(/\s/g, '').replace(',', '.');
  const expected = CHANNELS[station];
  if (!expected || !/^\d{3}(?:\.\d{1,3}|\d{3})$/.test(compact)) return false;
  return (compact.includes('.') ? Number(compact) : Number(compact) / 1000) === Number(expected);
}
function runwayVariants(r) {
  const n = r.slice(0, 2),
    b = r.slice(2),
    words = b === 'R' ? ['r', 'rechts', 'right'] : b === 'L' ? ['l', 'links', 'left'] : [];
  return b ? [r, ...words.map((w) => `${n} ${w}`)] : [r];
}
const R = (label, ...variants) => ({ label, variants, count: 1 });
const wave = (id, label, reject, tx) => ({ id, label, reject, tx });
export function frameFor(s) {
  const f = s.flight,
    p = f.profile,
    x = f.plan,
    rw = s.runway;
  const w = (de, eng) => t(s, de, eng);
  const arrivalTarget = (a) => w(`zum ${a}`, `to ${a}`);
  const CS = f.callsign;
  const inbound = isArrival(s) ? arrivalPlan(s) : null;
  const outbound = inbound ? null : departurePlan(s);
  const crossLeg = crossingLegAt(s, inbound ?? outbound);
  const crossing = crossLeg?.edge.crossing;
  const nextCrossing = (inbound ?? outbound)?.crossings[(s.crossingIndex ?? 0) + 1]?.edge.crossing;
  const exit = inbound?.exit ?? outbound?.hold;
  const apron = inbound?.target ?? p.apron;
  const byNames = (names) =>
    names.length < 2
      ? names.join('')
      : names.slice(0, -1).join(', ') + w(' und ', ' and ') + names.at(-1);
  const rolls = (route) => byNames(routeNames(route));
  const taxiRules = (route) => routeNames(route).map((seg) => R(`Rollweg ${seg}`, seg));
  const phonetic = [...CS.replace('-', '')].map((c) => RADIO_NAME[c.charCodeAt(0) - 65]).join(' ');
  const id = R('Rufzeichen', CS, CS.replace('-', ''), CS.replace('-', ' '), phonetic);
  const runway = (r = rw) => R(`Piste ${r}`, ...runwayVariants(r));
  const fit = (point, name = 'Meldepunkt') => R(name, point);
  const q = (nh = f.qnh) => R('QNH', `QNH ${nh}`, `Q N H ${nh}`);
  const sq = R('zugewiesener Squawk', `Squawk ${f.squawk}`, `Transponder ${f.squawk}`);
  const identRule = R('IDENT', 'IDENT');
  const directToEcho = R('Direkt zum Meldepunkt', `direkt ${p.first}`, `direct ${p.first}`);
  const freq = (st) => R(`Frequenz ${CHANNELS[st]}`, CHANNELS[st]);
  const apt = (name) =>
    R(
      'Gegenstelle',
      ...(name === 'GND'
        ? ['rollkontrolle', 'ground']
        : name === 'DEL'
          ? ['delivery']
          : ['turm', 'tower']),
    );
  const stationName = (st) =>
    st === 'GND'
      ? w('Köln Bonn Rollkontrolle', 'Köln/Bonn Ground')
      : st === 'DEL'
        ? w('Köln Bonn Delivery', 'Köln/Bonn Delivery')
        : w('Köln Bonn Turm', 'Köln/Bonn Tower');
  const atk = (de, eng) => `${CS}, ${w(de, eng)}`;
  const radio = (title, prompt, atc, model, rules, hint, runwayChecks) => ({
    kind: 'radio',
    title,
    prompt,
    atc,
    model,
    rules: [...rules, id],
    hint,
    runwayChecks,
  });
  const action = (title, prompt, choices, extra = {}) => ({
    kind: 'action',
    title,
    prompt,
    choices,
    ...extra,
  });
  const tune = (targetStation) => ({
    kind: 'tune',
    title: 'Frequenz einstellen',
    prompt: `Stelle ${STATIONS[targetStation]} ein. Erst nach dem Wechsel kann die neue Stelle gerufen werden.`,
    targetStation,
  });
  const initial = (st, englishPosition = '') =>
    radio(
      'Einleitungsanruf',
      `Rufe ${STATIONS[st]} mit deinem vollständigen Rufzeichen.`,
      undefined,
      `${stationName(st)}, ${CS}${w('', englishPosition ? `, ${englishPosition}` : '')}.`,
      [apt(st)],
    );
  const contact = (st) =>
    atk(
      `rufen Sie ${stationName(st)} ${CHANNELS[st]}.`,
      `contact ${stationName(st)} ${CHANNELS[st]}.`,
    );
  const contactBack = (st) =>
    w(
      `Rufe ${stationName(st)} ${CHANNELS[st]}, ${CS}.`,
      `Contact ${stationName(st)} ${CHANNELS[st]}, ${CS}.`,
    );
  const handoff = (st) =>
    radio('Frequenzwechsel', 'Lies den Frequenzwechsel zurück.', contact(st), contactBack(st), [
      freq(st),
      R('Rufen', 'rufe', 'contact', 'calling'),
    ]);
  const posReport = (title, point, alt) =>
    radio(
      title,
      'Melde die erreichte Position und deine Höhe.',
      undefined,
      w(`${CS}, ${point}, ${alt} Fuß.`, `${CS}, ${point}, ${alt} feet.`),
      [fit(point), R('Höhe', alt)],
    );
  const tickLabel = '15 Sekunden Simulationszeit vergehen lassen';
  const waitAction = (title, prompt, wrong, extra = []) =>
    action(title, prompt, [
      wave('wait', tickLabel),
      wave('early', 'Ohne weitere Freigabe fortfahren', wrong),
      ...extra,
    ]);
  const brief = f.brief,
    ev = f.events;
  const arrivalReport = () => {
    const model = w(
      `${CS}, ${brief.aircraft}, ${brief.persons} Person, ${brief.rules} aus ${brief.origin}, ${brief.minutes === 5 ? 'fünf' : brief.minutes} Minuten ${brief.side} von ${brief.point}, ${brief.altitude} Fuß, Info ${f.atis}, ${brief.intent}.`,
      `${CS}, ${brief.aircraft}, ${brief.persons} person on board, ${brief.rules} from ${brief.origin}, ${brief.minutes === 5 ? 'five' : brief.minutes} minutes ${brief.sideEn} of ${brief.point}, ${brief.altitude} feet, information ${f.atis}, ${brief.intentEn}.`,
    );
    return radio(
      'Anflug melden',
      'Melde Muster, Personen, Flugregeln, Herkunft, Position, Höhe, ATIS und Absicht.',
      atk(stationName('TWR'), stationName('TWR')),
      model,
      [
        R('Flugzeugmuster', brief.aircraft),
        R(
          'Personenzahl',
          `${brief.persons} Person`,
          'eine Person',
          `${brief.persons} person on board`,
          'one on board',
          `${brief.persons} POB`,
        ),
        R('Flugregeln', brief.rules),
        R('Herkunft', brief.origin, 'E D L C'),
        R('Entfernung', `${brief.minutes} Minuten`, `${brief.minutes} minutes`),
        fit(brief.point, 'Bezugspunkt'),
        R('Richtung', w(brief.side, brief.sideEn)),
        R('Höhe', brief.altitude),
        R('ATIS-Kennung', `Information ${f.atis}`, `Info ${f.atis}`),
        R('Landeabsicht', brief.intent, brief.intentEn, 'request landing'),
      ],
    );
  };
  const holdShort = R('Halteanweisung', 'halte vor', 'holding short');
  const holdPosition = R(
    'Position halten',
    'halte',
    'halte Position',
    'holding',
    'holding position',
  );
  const reportAck = (de, en = de) => R('Meldeauftrag', de, en);
  const vacatedAck = w('melde verlassen', 'will report vacated');
  const visChoice = (isGround = false) => {
    const seen = x.visible;
    const target = isGround ? ev.ground : ev.air;
    const rel = ev.air.above ? w('höher', 'above') : w('tiefer', 'below');
    const location = isGround
      ? w(
          `Verkehr, ${target.name}, ${target.miles} Meilen Endanflug Piste ${rw}.`,
          `traffic, ${target.name}, ${target.miles} miles final runway ${rw}.`,
        )
      : ev.sequenceTraffic
        ? w(
            `Verkehr, zwölf Uhr, ${target.miles} Meilen, selbe Richtung, im Anflug auf Piste ${rw}, ${target.name}.`,
            `traffic, twelve o’clock, ${target.miles} miles, same direction, on approach to runway ${rw}, ${target.name}.`,
          )
        : w(
            `Verkehr, ${ev.air.bearing} Uhr, ${target.miles} Meilen, kreuzt von ${ev.air.fromLeft ? 'links nach rechts' : 'rechts nach links'}, ${target.name}, ${ev.air.height} Fuß ${rel}.`,
            `traffic, ${ev.air.bearing} o’clock, ${target.miles} miles, crossing ${ev.air.fromLeft ? 'left to right' : 'right to left'}, ${target.name === 'Hubschrauber' ? 'helicopter' : target.name}, ${ev.air.height} feet ${rel}.`,
          );
    return action(
      'Verkehrsinformation',
      seen
        ? 'Blick nach draußen: Das gemeldete Luftfahrzeug ist erkennbar.'
        : 'Blick nach draußen: Das gemeldete Luftfahrzeug ist nicht erkennbar.',
      [
        wave(
          'seen',
          'Verkehr in Sicht melden',
          seen ? undefined : 'Ohne Sichtkontakt darfst du den Verkehr nicht als in Sicht melden.',
          w(`Verkehr in Sicht, ${CS}.`, `Traffic in sight, ${CS}.`),
        ),
        wave(
          'looking',
          ev.negativeContact ? 'Kein Kontakt melden' : 'Ausschau halten',
          undefined,
          ev.negativeContact
            ? w(`Kein Kontakt, ${CS}.`, `Negative contact, ${CS}.`)
            : w(`Halte Ausschau, ${CS}.`, `Looking out, ${CS}.`),
        ),
      ],
      {
        atc: `${CS}, ${location}${!isGround && target.name === 'Hubschrauber' ? w(' Melden Sie Verkehr in Sicht.', ' Report traffic in sight.') : ''}`,
        trafficRule: id,
      },
    );
  };
  const join =
    s.rerouted || s.pass > 1 || s.node === 'aConditionalPattern' || s.conditionalPattern
      ? 'downwind'
      : s.afterOrbit || ev.entryWithPattern
        ? 'base'
        : ev.approach;
  const side = x.right || s.afterOrbit || s.goCircuit ? 'right' : 'left';
  const [legDe, joinReportDe, legEn] = APPROACH[join][side];
  const [, baseDe, baseEn] = APPROACH.base[side];
  const leg = w(legDe, legEn);
  const intermediate = join === 'downwind' && s.node !== 'aRejoin';
  const reportDe = intermediate
    ? ev.reportBase && !s.goCircuit
      ? baseDe
      : joinReportDe
    : 'Endanflug';
  const reportEn = intermediate ? (ev.reportBase && !s.goCircuit ? baseEn : legEn) : 'final';
  const report = w(reportDe, reportEn);
  const runwayReason = {
    departing: w('abfliegender Verkehr', 'departing traffic'),
    landing: w('landender Verkehr', 'landing traffic'),
    inspection: w('Pistenkontrolle', 'runway inspection'),
  }[ev.runwayCause];
  const runwayDelay = {
    departing: w('wegen abfliegenden Verkehrs', 'due to departing traffic'),
    landing: w('wegen landenden Verkehrs', 'due to landing traffic'),
    inspection: w('wegen einer Pistenkontrolle', 'due to a runway inspection'),
  }[ev.runwayCause];
  const goReason =
    s.node === 'aGoLate'
      ? w('Verkehr auf der Piste', 'traffic on the runway')
      : s.simSeconds < s.arrivalTrafficThresholdAt
        ? w('Verkehr im Endanflug', 'traffic on final')
        : s.simSeconds < s.arrivalTrafficVacatedAt
          ? w('Verkehr auf der Piste', 'traffic on the runway')
          : s.simSeconds < s.followingUntil
            ? ev.air.wake
              ? w('Vorsicht Wirbelschleppen', 'caution wake turbulence')
              : w('Verkehr voraus', 'traffic ahead')
            : ev.runwayCause === 'inspection'
              ? runwayReason
              : w('Piste nicht frei', 'runway not clear');
  const svfrRule = R('Sonder-VFR', 'Sonder VFR', 'Sonder-VFR', 'special VFR');
  const departureRoute = w(`über ${p.name}`, `via ${p.name}`);
  const exitAt = departurePoint(s);
  const inAlt = s.clearedAltitude ?? (ev.entryMode === 'heading' ? '1800' : f.altitude);
  const currentWind = s.changed ? f.revisedWind : f.wind;
  const beforeGround = w(
    `nach dem Verlassen der Piste rufen Sie ${stationName('GND')} ${CHANNELS.GND}`,
    `after vacating the runway, contact ${stationName('GND')} ${CHANNELS.GND}`,
  );
  const beforeGroundBack = w(
    `Nach dem Verlassen der Piste rufe ${stationName('GND')} ${CHANNELS.GND}`,
    `After vacating the runway, contact ${stationName('GND')} ${CHANNELS.GND}`,
  );
  const timingForGround = R(
    'Wechsel erst nach Abrollen',
    'nach dem verlassen der piste',
    'nach verlassen der piste',
    'after vacating the runway',
    'when vacated',
  );
  const crossTraffic = s.crossingTraffic?.name ?? ev.ground.name;
  const crossDeparting = s.crossingTraffic?.movement === 'departing';
  const crossCondition = crossDeparting
    ? w(
        `hinter dem abfliegenden Verkehr, ${crossTraffic}`,
        `behind the departing traffic, ${crossTraffic}`,
      )
    : w(
        `hinter dem landenden Verkehr, ${crossTraffic}`,
        `behind the landing traffic, ${crossTraffic}`,
      );
  const taxiSegments = () => departurePlan(s, rw, s.groundNode);
  const via = (route) => (route.length ? w(` über ${rolls(route)}`, ` via ${rolls(route)}`) : '');
  const holdLabel = () => `Piste ${rw}`;
  const holdLabelEn = () => `runway ${rw}`;
  const holdingPointRule = R('Rollhalt', 'rollhalt', 'holding point');
  const taxiText = (plan) => {
    const cross = plan.crossing?.crossing;
    return w(
      `rollen Sie zum Rollhalt ${holdLabel()}${via(plan.route)}${cross ? `, halten Sie vor Piste ${cross.runway}` : ''}.`,
      `taxi to holding point ${holdLabelEn()}${via(plan.route)}${cross ? `, hold short of runway ${cross.runway}` : ''}.`,
    );
  };
  const monitor = (target) =>
    radio(
      'Frequenz nur abhören',
      'Frequenz wechseln und zuhören. Nicht selbst rufen.',
      atk(
        `wenn abflugbereit, Monitor ${stationName(target)} ${CHANNELS[target]}.`,
        `when ready for departure, monitor ${stationName(target)} ${CHANNELS[target]}.`,
      ),
      w(
        `Wenn abflugbereit, Monitor ${stationName(target)} ${CHANNELS[target]}, ${CS}.`,
        `When ready for departure, monitoring ${stationName(target)} ${CHANNELS[target]}, ${CS}.`,
      ),
      [
        freq(target),
        R('Monitor', 'monitor', 'monitoring'),
        R('Zeitpunkt', 'wenn abflugbereit', 'when ready for departure'),
      ],
    );
  const pendingCall = hasRepeat(s);
  const notUnderstood = (atc) =>
    radio(
      'Unverständlicher Funkspruch',
      'Ein Teil des Funkspruchs war unverständlich. Fordere eine Wiederholung an, statt zu raten.',
      atc,
      w(`${CS}, wiederholen Sie.`, `${CS}, say again.`),
      [R('Wiederholung erbitten', 'wiederholen sie', 'bitte wiederholen', 'say again')],
    );
  const go = w(`Starte durch, ${CS}.`, `Going around, ${CS}.`);
  const ownGo = w(`${CS}, starte durch.`, `${CS}, going around.`);
  const goRule = R('Durchstarten', 'starte durch', 'going around', 'go around');
  // Scores and user interface do not modify any of the simulation timings.
  const takeoff = R('Startfreigabe', 'Start frei', 'cleared for take-off', 'cleared for takeoff');
  const landing = R('Landefreigabe', 'Landung frei', 'cleared to land');
  const lineUp = R(
    'Aufrollen',
    'rolle zum Abflugpunkt',
    'rolle auf',
    'lining up',
    'line up',
    'lineup',
  );
  const atFinal = R('Endanflug', 'Endanflug', 'final');
  switch (s.node) {
    case 'statusQuery': {
      const query = s.statusQuery;
      if (query.kind === 'heading') {
        return radio(
          'Steuerkurs auf Anfrage melden',
          `Kursanzeige: ${query.heading}°`,
          atk('melden Sie Ihren Steuerkurs.', 'report your heading.'),
          w(`${CS}, Steuerkurs ${query.heading}.`, `${CS}, heading ${query.heading}.`),
          [R('Steuerkurs', `Steuerkurs ${query.heading}`, `heading ${query.heading}`)],
        );
      }
      const where = w(
        `${query.minutes} Minuten ${brief.side} von ${brief.point}`,
        `${query.minutes} minutes ${brief.sideEn} of ${brief.point}`,
      );
      const report = w(`${where}, ${s.altitude} Fuß`, `${where}, ${s.altitude} feet`);
      return radio(
        'Position und Höhe auf Anfrage melden',
        `${where} · ${s.altitude} ft · außerhalb der Kontrollzone`,
        atk('melden Sie Position und Höhe.', 'report your position and altitude.'),
        `${CS}, ${report}.`,
        [
          R('Entfernung', `${query.minutes} Minuten`, `${query.minutes} minutes`),
          R('Richtung', brief.side, brief.sideEn),
          fit(brief.point, 'Bezugspunkt'),
          R('Höhe', s.altitude),
        ],
      );
    }
    case 'atis': {
      const info = `Information ${f.atis}`;
      const atc = `Köln/Bonn ${info}. Met report time ${f.metReportUtc} UTC. Runway in use ${rw}. Wind ${f.wind} degrees, ${f.windSpeed} knots. Visibility 10 kilometres or more. QNH ${f.qnh}. End of ${info}.`;
      return action(
        'ATIS abhören',
        'Notiere Kennbuchstabe, Piste und QNH. Im Funk musst du die Information selbst nennen.',
        [wave('heard', 'ATIS aufgenommen')],
        { atc, atcStation: 'ATIS' },
      );
    }
    case 'aTune':
      return tune('TWR');
    case 'aCall':
      return initial('TWR', `${brief.minutes} minutes ${brief.sideEn} of ${brief.point}`);
    case 'aRequest':
      return arrivalReport();
    case 'aStandby':
      return action(
        'Turm meldet sich wieder',
        'Standby nicht zurücklesen. Außerhalb der Kontrollzone bleiben.',
        [wave('heard', 'Weitere Anweisung abwarten')],
        { atc: atk('Standby.', 'Standby.') },
      );
    case 'aSvfrRequest':
      return radio(
        'Wetteränderung · Sonder-VFR',
        'Außerhalb der Kontrollzone · Sonder-VFR aus Pilotensicht möglich.',
        atk(
          `Flugplatzsicht ${ev.wx.visibility} Meter, Hauptwolkenuntergrenze ${ev.wx.ceiling} Fuß über Grund. VFR-Einflug derzeit nicht möglich.`,
          `aerodrome visibility ${ev.wx.visibility} metres, ceiling ${ev.wx.ceiling} feet. VFR entry not available.`,
        ),
        w(
          `Erbitte Sonder-VFR zur Landung über ${p.name}, ${CS}.`,
          `Request special VFR for landing via ${p.name}, ${CS}.`,
        ),
        [svfrRule, R('Antrag', 'erbitte', 'request'), fit(p.name, 'Einflugroute')],
      );
    case 'aDelay': {
      const cause = x.svfr ? w('wegen IFR-Verkehrs', 'due to IFR traffic') : runwayDelay;
      return radio(
        'Einflug verzögert',
        'Bestätige, dass du außerhalb bleibst.',
        atk(
          `${x.svfr ? 'Sonder-VFR derzeit nicht möglich, ' : ''}bleiben Sie außerhalb der Kontrollzone, erwarten Sie Verzögerung ${cause}.`,
          `${x.svfr ? 'special VFR not available at present, ' : ''}remain outside the control zone, expect delay ${cause}.`,
        ),
        w(
          `Bleibe außerhalb der Kontrollzone, ${CS}.`,
          `Remaining outside the control zone, ${CS}.`,
        ),
        [R('Außerhalb bleiben', 'bleibe außerhalb', 'remaining outside')],
      );
    }
    case 'aOutside':
      return waitAction(
        'Vor der Zone',
        'Der Einflug ist noch nicht freigegeben.',
        'Eine Warteanweisung ist keine Einflugfreigabe.',
        [wave('divert', 'Anflug abbrechen und außerhalb bleiben')],
      );
    case 'aDivert':
      return radio(
        'Anflugabbruch melden',
        'Melde dem Turm, dass du den Anflug abbrichst und außerhalb bleibst.',
        undefined,
        w(
          `${CS}, breche den Anflug ab, bleibe außerhalb der Kontrollzone.`,
          `${CS}, discontinuing approach, remaining outside the control zone.`,
        ),
        [
          R('Anflugabbruch', 'breche den anflug ab', 'discontinuing approach'),
          R('Außerhalb bleiben', 'bleibe außerhalb', 'remaining outside'),
        ],
      );
    case 'aIdent': {
      const newCode = ev.ident === 'code';
      const msg = newCode ? `Squawk ${f.squawk} ${w('und', 'and')} IDENT` : 'Squawk IDENT';
      return radio(
        'Transponder · IDENT',
        'Bestätige IDENT und nur dann einen neuen Code, wenn er auch angewiesen wurde.',
        atk(`${msg}.`, `${msg}.`),
        `${msg}, ${CS}.`,
        [identRule, ...(newCode ? [sq] : [])],
      );
    }
    case 'aDirect':
      return radio(
        'Direkt Echo 1 · noch kein Einflug',
        'Fliege nur zu Echo 1 und bleibe bis zur Einflugfreigabe außerhalb.',
        atk(
          `fliegen Sie direkt ${p.point}, melden Sie ${p.point}.`,
          `proceed direct ${p.point}, report ${p.point}.`,
        ),
        w(`Direkt ${p.point}, ${CS}.`, `Direct ${p.point}, ${CS}.`),
        [directToEcho, reportAck(p.point)],
      );
    case 'aDirectFly':
      return action(
        'Direkt zum äußeren Meldepunkt',
        'Echo 1 liegt in dieser Übung außerhalb der Kontrollzone. Der direkte Flug dorthin ist keine Einflugfreigabe.',
        [
          wave('fly', `Direkt ${p.point}`),
          wave('enter', 'In die Kontrollzone einfliegen', 'Einflugfreigabe fehlt.'),
        ],
      );
    case 'aOutsidePoint':
      return posReport('Echo 1 außerhalb melden', p.point, brief.altitude);
    case 'aEntry': {
      if (pendingCall) return notUnderstood(atk('… Kontrollzone …', '… control zone …'));
      const viaHeading = ev.entryMode === 'heading';
      // On a direct arrival the pilot has already reported Echo 1 outside the zone.
      const point = arrivingDirect(s) ? (ev.echoTwo ? p.last : null) : p.point;
      const includeCode = s.squawk !== f.squawk;
      const height = inAlt !== brief.altitude;
      const route = viaHeading
        ? w(`Steuerkurs ${ev.entryHeading}`, `heading ${ev.entryHeading}`)
        : w(`über ${p.name}`, `via ${p.name}`);
      const control = w(
        viaHeading ? `in die Kontrollzone ein, ${route}` : `in die Kontrollzone ${route}`,
        `the control zone${viaHeading ? ',' : ''} ${route}`,
      );
      const altitude = height
        ? viaHeading
          ? w(`, sinken Sie auf ${inAlt} Fuß`, `, descend to ${inAlt} feet`)
          : w(`, Flughöhe ${inAlt} Fuß`, `, altitude ${inAlt} feet`)
        : '';
      const altBack =
        viaHeading && height
          ? w(`, sinke auf ${inAlt} Fuß`, `, descend to ${inAlt} feet`)
          : altitude;
      const data = w(
        `, Piste ${rw}, QNH ${f.qnh}${includeCode ? `, Squawk ${f.squawk}` : ''}`,
        `, runway ${rw}, QNH ${f.qnh}${includeCode ? `, squawk ${f.squawk}` : ''}`,
      );
      const special = x.svfr ? w('Sonder-VFR genehmigt, ', 'Special VFR approved, ') : '';
      const circuit = ev.entryWithPattern
        ? w(
            `${side === 'right' ? 'Rechts' : 'Links'}platzrunde Piste ${rw}`,
            `${side} traffic circuit runway ${rw}`,
          )
        : '';
      const circuitAtc = circuit
        ? w(` Fliegen Sie in die ${circuit} ein.`, ` Join ${circuit}.`)
        : '';
      const circuitBack = circuit ? w(`. Fliege in die ${circuit} ein`, `. Join ${circuit}`) : '';
      const finalReport = circuit ? w('Endanflug', 'final') : '';
      const reports = [point, finalReport].filter(Boolean);
      const reportText =
        reports.length === 2
          ? w(`${point} und anschließend den ${finalReport}`, `${point} and then ${finalReport}`)
          : reports[0];
      const reportAtc = reports.length
        ? w(` Melden Sie ${reportText}.`, ` Report ${reportText}.`)
        : '';
      const reportBack = reports.length ? `, ${reports.join(', ')}` : '';
      return radio(
        x.svfr ? 'Sonder-VFR-Einflug' : 'Einflug in die Kontrollzone',
        'Lies die Freigabe und alle zugewiesenen Werte zurück. Nenne die angeordneten Meldepunkte bzw. Abschnitte.',
        atk(
          `${special}fliegen Sie ${control}${data}${altitude}.${circuitAtc}${reportAtc}`,
          `${special}enter ${control}${data}${altitude}.${circuitAtc}${reportAtc}`,
        ),
        w(
          `${special}${special ? 'fliege' : 'Fliege'} ${control}${data}${altBack}${circuitBack}${reportBack}, ${CS}.`,
          `${special}${special ? 'enter' : 'Enter'} ${control}${data}${altBack}${circuitBack}${reportBack}, ${CS}.`,
        ),
        [
          R(
            'Einflugfreigabe',
            'fliege in die kontrollzone',
            'einflug genehmigt',
            'enter control zone',
            'enter the control zone',
            'entering control zone',
          ),
          fit(route, viaHeading ? 'Steuerkurs' : 'Einflugroute'),
          runway(),
          q(),
          ...(includeCode ? [sq] : []),
          ...(point ? [reportAck(point)] : []),
          ...(height ? [R('Zugewiesene Höhe', inAlt)] : []),
          ...(x.svfr ? [svfrRule] : []),
          ...(circuit ? [R('Platzrunde', circuit), reportAck('Endanflug', 'final')] : []),
        ],
        reports.length
          ? 'Die Punkte im Readback nennen; die tatsächliche Meldung kommt erst beim Erreichen.'
          : undefined,
        [rw],
      );
    }
    case 'aEnter':
      return action('Einflug ausführen', `Fliege gemäß der erhaltenen Einflugfreigabe.`, [
        wave('enter', 'Freigegebenen Einflug fliegen'),
        wave(
          'shortcut',
          'Direkt in den Endanflug abkürzen',
          'Nur der zugewiesene Einflug ist freigegeben.',
        ),
      ]);
    case 'aReportPoint':
      return posReport('Echo 1 melden', p.point, inAlt);
    case 'aEchoInstruction':
      return radio(
        'Weiterer Meldepunkt',
        'Lies die Route und bestätige den Meldeauftrag.',
        atk(
          `fliegen Sie weiter über ${p.last}, melden Sie ${p.last}.`,
          `proceed via ${p.last}, report ${p.last}.`,
        ),
        w(`Weiter über ${p.last}, ${CS}.`, `Via ${p.last}, ${CS}.`),
        [R('Route', `über ${p.last}`, `via ${p.last}`), reportAck(p.last)],
      );
    case 'aEchoFly':
      return action('Auf der Echo-Route', 'Melde den inneren Punkt erst nach Erreichen.', [
        wave('fly', `Zu ${p.last} fliegen`),
      ]);
    case 'aEchoReport':
      return posReport('Inneren Meldepunkt melden', p.last, inAlt);
    case 'aTraffic':
      return visChoice();
    case 'aSightReport':
      return radio(
        'Verkehr in Sicht melden',
        'Blick nach draußen: Das zuvor gemeldete Luftfahrzeug ist jetzt erkennbar.',
        undefined,
        w(`${CS}, Verkehr in Sicht.`, `${CS}, traffic in sight.`),
        [R('Sichtkontakt', 'Verkehr in Sicht', 'traffic in sight')],
      );
    case 'aFollow':
      return radio(
        'Landereihenfolge',
        'Verkehr ist in Sicht. Lies Landereihenfolge und Folgeanweisung zurück.',
        atk(
          `Nummer zwo, folgen Sie der ${ev.air.name}${ev.air.wake ? ', Vorsicht Wirbelschleppen' : ''}.`,
          `number two, follow the ${ev.air.name}${ev.air.wake ? ', caution wake turbulence' : ''}.`,
        ),
        w(`Nummer zwo, folge dem Verkehr, ${CS}.`, `Number two, following the traffic, ${CS}.`),
        [
          R('Landereihenfolge', 'Nummer zwo', 'number two'),
          R('Folgeanweisung', 'folge', 'following', 'follow'),
          R('Bezugsverkehr', 'Verkehr', 'traffic', ev.air.name),
        ],
      );
    case 'aSpacing':
      return radio(
        'Anflugfolge klären',
        'Bestätige, dass du den Endanflug noch nicht aufnimmst.',
        atk(
          'bleiben Sie außerhalb des Endanflugs, erwarten Sie weitere Anweisungen.',
          'remain clear of final approach, expect further instructions.',
        ),
        w(`Bleibe außerhalb des Endanflugs, ${CS}.`, `Remaining clear of final approach, ${CS}.`),
        [R('Endanflug freihalten', 'außerhalb des endanflugs', 'clear of final approach')],
      );
    case 'aSpacingWait':
      return waitAction(
        'Verkehr abwarten',
        'Die Anflugfolge ist noch nicht frei.',
        'Du hast dafür noch keine Einweisung erhalten.',
      );
    case 'aChange':
      return radio(
        'Pisten- und QNH-Änderung',
        'Übernimm die neue Piste und das aktualisierte QNH.',
        atk(
          `Pistenwechsel, erwarten Sie Piste ${p.altRunway}, QNH ${f.revisedQnh}.`,
          `runway change, expect runway ${p.altRunway}, QNH ${f.revisedQnh}.`,
        ),
        w(
          `Erwarte Piste ${p.altRunway}, QNH ${f.revisedQnh}, ${CS}.`,
          `Expect runway ${p.altRunway}, QNH ${f.revisedQnh}, ${CS}.`,
        ),
        [runway(p.altRunway), q(f.revisedQnh)],
        'Die alte Pistenzuweisung ist nicht mehr gültig.',
        [p.altRunway],
      );
    case 'aPlace':
      return radio(
        'Flugplatz in Sicht',
        'Blick nach draußen: Der Flugplatz ist erkennbar.',
        atk('haben Sie den Flugplatz in Sicht?', 'do you have the aerodrome in sight?'),
        w(`Flugplatz in Sicht, ${CS}.`, `Aerodrome in sight, ${CS}.`),
        [R('Flugplatz in Sicht', 'Flugplatz in Sicht', 'Platz in Sicht', 'aerodrome in sight')],
      );
    case 'aOrbit':
      return radio(
        'Vollkreis rechts',
        'Der Turm weist zur Staffelung einen rechten Vollkreis an.',
        atk(
          'machen Sie einen Vollkreis rechts, danach fliegen Sie direkt in den rechten Queranflug Piste ' +
            rw +
            ', melden Sie Endanflug.',
          'make one orbit right, then proceed direct right base runway ' + rw + ', report final.',
        ),
        w(
          `Vollkreis rechts, danach direkt in den rechten Queranflug Piste ${rw}, Endanflug, ${CS}.`,
          `One orbit right, then direct right base runway ${rw}, final, ${CS}.`,
        ),
        [
          R('Vollkreis rechts', 'Vollkreis rechts', 'orbit right'),
          R('Rechter Queranflug', 'rechten Queranflug', 'right base'),
          runway(),
          reportAck('Endanflug', 'final'),
        ],
        undefined,
        [rw],
      );
    case 'aOrbitMove':
      return action(
        'Vollkreis rechts fliegen',
        'Erst nach dem Vollkreis geht es weiter in den rechten Queranflug.',
        [wave('orbit', 'Vollkreis ausführen')],
      );
    case 'aConditionalPattern': {
      const condition = w('hinter dem genannten Verkehr', 'behind the reported traffic');
      const circuit = w(
        `${side === 'right' ? 'Rechts' : 'Links'}platzrunde Piste ${rw}`,
        `${side} traffic circuit runway ${rw}`,
      );
      return radio(
        'Bedingte Anweisung zur Platzrunde',
        'Nur hinter dem eindeutig gesichteten Verkehr einfliegen; die Bedingung am Ende erneut bestätigen.',
        atk(
          `${condition} (${ev.air.name}), fliegen Sie in die ${circuit} ein, dahinter. Melden Sie ${report}.`,
          `${condition} (${ev.air.name}), join ${circuit}, behind. Report ${report}.`,
        ),
        w(
          `${condition}, fliege in die ${circuit} ein, dahinter, ${report}, ${CS}.`,
          `${condition}, join ${circuit}, behind, ${report}, ${CS}.`,
        ),
        [
          R('Bedingung', condition),
          R('Schlussbedingung', 'dahinter', 'behind'),
          R('Platzrunde', circuit),
          runway(),
          reportAck(reportDe, reportEn),
        ],
        undefined,
        [rw],
      );
    }
    case 'aWaitPattern':
      return waitAction(
        'Bedingung abwarten',
        'Der gesichtete Verkehr ist zuerst dran.',
        'Die Anweisung gilt erst hinter diesem Verkehr.',
      );
    case 'aPattern':
    case 'aRejoin': {
      const rejoin = s.node === 'aRejoin';
      const prefix = rejoin ? w(`steigen Sie auf ${inAlt} Fuß, `, `climb to ${inAlt} feet, `) : '';
      const backPrefix = rejoin ? w(`Steige auf ${inAlt} Fuß, `, `Climb to ${inAlt} feet, `) : '';
      const unable = !rejoin && !s.rerouted && join === 'direct' && ev.unable;
      const atcLeg =
        join === 'direct'
          ? 'fliegen Sie direkt in den Endanflug'
          : `fliegen Sie ${ev.placeQuestion && join === 'base' ? 'direkt ' : ''}in den ${leg}`;
      const backLeg =
        join === 'direct'
          ? 'fliege direkt in den Endanflug'
          : `fliege ${ev.placeQuestion && join === 'base' ? 'direkt ' : ''}in den ${leg}`;
      const f = radio(
        rejoin ? 'Erneuter Anflug' : 'Einweisung in den Anflug',
        unable
          ? 'Im Simulator kannst du den Direktanflug aus dieser Position nicht stabil annehmen. Melde, dass er nicht möglich ist, und erbitte den Gegenanflug.'
          : 'Lies Anflugabschnitt und Piste zurück. Beachte den Meldeauftrag.',
        atk(
          `${prefix}${atcLeg} Piste ${rw}, melden Sie ${report}.`,
          `${prefix}${join === 'direct' ? 'make straight-in approach' : `join ${leg}`} runway ${rw}, report ${report}.`,
        ),
        w(
          `${backPrefix}${backLeg} Piste ${rw}${join === 'direct' ? '' : `, ${report}`}, ${CS}.`,
          `${backPrefix}${join === 'direct' ? 'Straight-in approach' : `join ${leg}`} runway ${rw}, will report ${report}, ${CS}.`,
        ),
        [
          R('Zugewiesener Anflugabschnitt', leg, reportDe, backLeg, legEn,
              ...(join === 'direct' && s.flight.config.lang === 'en' ? ['straight-in approach'] : [])),
          runway(),
          reportAck(reportDe, reportEn),
          ...(prefix ? [R('Zielhöhe', inAlt)] : []),
        ],
        undefined,
        [rw],
      );
      return unable
        ? {
            ...f,
            model: w(
              `Direktanflug nicht möglich, erbitte Gegenanflug, ${CS}.`,
              `Unable straight-in, request downwind, ${CS}.`,
            ),
            rules: [
              id,
              R('Nicht möglich', 'nicht möglich', 'unable'),
              R('Alternative', 'Gegenanflug', 'downwind'),
            ],
            runwayChecks: undefined,
          }
        : f;
    }
    case 'aFly':
      return action(
        'Anflug fortsetzen',
        intermediate
          ? `Der Turm erwartet die Meldung: ${report}.`
          : 'Die Meldung ist erst fällig, wenn du im Endanflug bist.',
        [
          wave('fly', 'Zugewiesenen Anflug fliegen'),
          wave(
            'shortcut',
            'Ohne neuen Funkkontakt direkt landen',
            'Eine Anweisung zum Anflug ist keine Landefreigabe.',
          ),
        ],
      );
    case 'aIntermediate':
      return radio(
        'Anflugabschnitt melden',
        `Du bist jetzt im angewiesenen Abschnitt: ${reportDe}.`,
        undefined,
        w(`${CS}, ${reportDe} Piste ${rw}.`, `${CS}, ${reportEn} runway ${rw}.`),
        [R('Anflugabschnitt', reportDe, reportEn), runway()],
        undefined,
        [rw],
      );
    case 'aContinueFinal': {
      if (ev.turnReport)
        return radio(
          'Eindrehen in den Endanflug',
          'Bestätige das Fortsetzen und nenne, wann du dich melden sollst.',
          atk(
            `setzen Sie den Anflug fort, melden Sie Eindrehen in den Endanflug Piste ${rw}.`,
            `continue approach, report turning final runway ${rw}.`,
          ),
          w(
            `Setze den Anflug fort, Eindrehen in den Endanflug Piste ${rw}, ${CS}.`,
            `Continue approach, turning final runway ${rw}, ${CS}.`,
          ),
          [
            R('Anflug fortsetzen', 'setze den anflug fort', 'continue approach'),
            reportAck('Eindrehen in den Endanflug', 'turning final'),
            runway(),
          ],
          undefined,
          [rw],
        );
      return radio(
        'In den Endanflug einfliegen',
        'Bestätige Anweisung, Piste und Meldeauftrag.',
        atk(
          `drehen Sie in den Endanflug Piste ${rw}, melden Sie Endanflug.`,
          `turn final runway ${rw}, report final.`,
        ),
        w(`Drehe in den Endanflug Piste ${rw}, ${CS}.`, `Turn final runway ${rw}, ${CS}.`),
        [atFinal, runway(), reportAck('Endanflug', 'final')],
        undefined,
        [rw],
      );
    }
    case 'aFlyFinal':
      return action(
        s.turnReportAssigned ? 'In den Endanflug eindrehen' : 'Endanflug erreichen',
        'Du hast noch keine Landefreigabe.',
        [wave('fly', 'In den Endanflug fliegen')],
      );
    case 'aTurnReport':
      return radio(
        'Eindrehen melden',
        'Du drehst gerade in den Endanflug ein.',
        undefined,
        w(`${CS}, Eindrehen in den Endanflug Piste ${rw}.`, `${CS}, turning final runway ${rw}.`),
        [reportAck('Eindrehen in den Endanflug', 'turning final'), runway()],
        undefined,
        [rw],
      );
    case 'aReachFinal':
      return action(
        'Endanflug erreicht',
        'Du hast das Eindrehen bereits gemeldet. Du hast noch keine Landefreigabe.',
        [wave('fly', 'Anflug fortsetzen')],
      );
    case 'aFinalAgain':
    case 'aFinalReport':
      return radio(
        'Endanflug melden',
        s.node === 'aFinalAgain'
          ? 'Du bist weiter im Endanflug und hast noch keine Landefreigabe. Melde deine Position noch einmal.'
          : 'Du bist im Endanflug.',
        undefined,
        w(`${CS}, Endanflug Piste ${rw}.`, `${CS}, final runway ${rw}.`),
        [atFinal, runway()],
        undefined,
        [rw],
      );
    case 'aContinue':
      return radio(
        'Landefreigabe steht aus',
        'Bestätige den fortgesetzten Anflug, nicht die Landung.',
        atk(`setzen Sie den Anflug fort, Piste ${rw}.`, `continue approach, runway ${rw}.`),
        w(`Setze den Anflug fort, Piste ${rw}, ${CS}.`, `Continue approach, runway ${rw}, ${CS}.`),
        [
          R(
            'Anflug fortsetzen',
            'setze den Anflug fort',
            'setze Anflug fort',
            'continue approach',
            'continuing approach',
          ),
          runway(),
        ],
        undefined,
        [rw],
      );
    case 'aLater':
      return action('Im Endanflug', 'Die Landefreigabe fehlt noch.', [
        wave('wait', tickLabel),
        wave('land', 'Landen', 'Ohne Landefreigabe darfst du hier nicht landen.'),
        wave('go', 'Durchstarten und melden', undefined, ownGo),
      ]);
    case 'aGo':
    case 'aGoLate': {
      const title =
        s.node === 'aGoLate' ? 'Durchstarten nach Landefreigabe' : 'Durchstarten auf Anweisung';
      if (!hasGoCircuit(s))
        return radio(
          title,
          'Bestätige das Durchstarten.',
          atk(`starten Sie durch, ${goReason}.`, `go around, ${goReason}.`),
          go,
          [goRule],
        );
      return radio(
        title,
        'Bestätige das Durchstarten, die Platzrunde und den Meldeauftrag.',
        atk(
          `starten Sie durch, ${goReason}. Fliegen Sie in die Rechtsplatzrunde Piste ${rw}, melden Sie rechten Gegenanflug.`,
          `go around, ${goReason}. Join right traffic circuit runway ${rw}, report right downwind.`,
        ),
        w(
          `Starte durch, fliege in die Rechtsplatzrunde Piste ${rw}, rechter Gegenanflug, ${CS}.`,
          `Going around, joining right traffic circuit runway ${rw}, right downwind, ${CS}.`,
        ),
        [
          goRule,
          runway(),
          R('Rechtsplatzrunde', 'rechtsplatzrunde', 'right traffic circuit'),
          reportAck('rechter Gegenanflug', 'right downwind'),
        ],
        undefined,
        [rw],
      );
    }
    case 'aPilotGo':
      return radio(
        'Durchstarten selbst melden',
        x.unstable && s.pass === 1
          ? 'Der Anflug ist instabil. Du startest durch.'
          : 'Du startest durch und meldest das Manöver.',
        undefined,
        ownGo,
        [goRule],
      );
    case 'aLand': {
      const bundle = canBundleGround(s);
      const clearance = w(`Piste ${rw}, Landung frei`, `Runway ${rw}, cleared to land`);
      const wind = w(
        `Wind ${currentWind} Grad, ${f.windSpeed} Knoten`,
        `Wind ${currentWind} degrees, ${f.windSpeed} knots`,
      );
      return radio(
        'Landefreigabe',
        bundle
          ? 'Lies Landefreigabe, Piste und den Zeitpunkt des Frequenzwechsels zurück.'
          : 'Lies Landefreigabe und Piste zurück. Wind wird nicht zurückgelesen.',
        `${CS}, ${bundle ? `${beforeGround}. ${clearance}. ${wind}.` : `${wind}. ${clearance}.`}`,
        `${clearance}${bundle ? `. ${beforeGroundBack}` : ''}, ${CS}.`,
        [runway(), landing, ...(bundle ? [timingForGround, freq('GND'), apt('GND')] : [])],
        undefined,
        [rw],
      );
    }
    case 'aLandDecision': {
      const unstable = x.unstable && s.pass === 1;
      return action(
        'Entscheidung im Endanflug',
        unstable
          ? 'Aus dem Cockpit: Der Anflug ist instabil. Die Landefreigabe ändert daran nichts.'
          : 'Aus dem Cockpit: Der Anflug ist stabil, die Piste ist frei.',
        [
          wave(
            'land',
            `Landung auf Piste ${rw} fortsetzen`,
            unstable
              ? 'Der Trainer lässt eine Landung aus einem instabilen Anflug nicht zu.'
              : undefined,
          ),
          wave('go', 'Durchstarten und melden', undefined, ownGo),
        ],
      );
    }
    case 'aExitInstr':
      return radio(
        'Piste verlassen',
        'Bestätige den Abrollweg.',
        atk(`verlassen Sie die Piste über ${exit}.`, `vacate runway via ${exit}.`),
        w(`Verlasse über ${exit}, ${CS}.`, `Vacate via ${exit}, ${CS}.`),
        [fit(exit, 'Abrollweg')],
      );
    case 'aVacate':
      return action(
        'Abrollen',
        `Die Piste wird erst nach vollständigem Abrollen über ${exit} als frei markiert.`,
        [
          wave('vacate', `Piste über ${exit} vollständig verlassen`),
          wave(
            'early',
            'Schon jetzt Rollkontrolle rufen',
            'Rollkontrolle erst rufen, wenn die Piste vollständig verlassen ist.',
          ),
        ],
      );
    case 'aVacatedReport':
      return radio(
        'Piste verlassen melden',
        `Du hast Piste ${rw} über ${exit} verlassen und bist noch beim Turm.`,
        undefined,
        w(`${CS}, Piste ${rw} verlassen.`, `${CS}, runway ${rw} vacated.`),
        [runway(), R('Piste verlassen', 'verlassen', 'vacated')],
        undefined,
        [rw],
      );
    case 'aGroundHandoff':
      return ev.lateGroundHandoff
        ? handoff('GND')
        : radio(
            'Frequenzwechsel nach dem Abrollen',
            'Lies auch die Bedingung für den Wechsel zurück.',
            `${CS}, ${beforeGround}.`,
            `${beforeGroundBack}, ${CS}.`,
            [timingForGround, freq('GND'), apt('GND')],
          );
    case 'aGroundTune':
      return tune('GND');
    case 'aGroundCall':
      return initial('GND', `at ${exit}`);
    case 'aGroundStandby':
    case 'dGroundStandby':
      return action(
        'Standby',
        'Warte, bis sich die Rollkontrolle wieder meldet. Keine Antwort auf Standby.',
        [wave('heard', 'Abwarten')],
        { atc: atk(`${stationName('GND')}, Standby.`, `${stationName('GND')}, standby.`) },
      );
    case 'aGroundRequest':
      return radio(
        'Rollen nach der Landung erbitten',
        `Rollweg: ${exit} · Rollziel: ${apron}`,
        atk(stationName('GND'), stationName('GND')),
        w(
          `${CS}, Position ${exit}, erbitte Rollen ${arrivalTarget(apron)}.`,
          `${CS}, at ${exit}, request taxi ${arrivalTarget(apron)}.`,
        ),
        [
          fit(exit, 'Position'),
          fit(apron, 'Rollziel'),
          R('Rollanfrage', 'erbitte rollen', 'request taxi'),
        ],
      );
    case 'aTaxiIn': {
      const route = rolls(inbound.route);
      const beforeCrossing = crossing
        ? w(
            `, halten Sie vor Piste ${crossing.runway}`,
            `, hold short of runway ${crossing.runway}`,
          )
        : '';
      const holdBack = crossing
        ? w(`, halte vor Piste ${crossing.runway}`, `, holding short of runway ${crossing.runway}`)
        : '';
      const taxi = (via) =>
        w(
          `rollen Sie ${arrivalTarget(apron)} über ${via}${beforeCrossing}.`,
          `taxi ${arrivalTarget(apron)} via ${via}${beforeCrossing}.`,
        );
      const first =
        ev.amendTaxi && inbound.correction
          ? `${taxi(byNames(inbound.correction))} ${w('Berichtigung: ', 'Correction: ')}`
          : '';
      return radio(
        'Rollfreigabe nach der Landung',
        'Lies nur das endgültige Ziel und den vollständigen Rollweg zurück.',
        `${CS}, ${first}${taxi(route)}`,
        w(
          `Rolle ${arrivalTarget(apron)} über ${route}${holdBack}, ${CS}.`,
          `Taxi ${arrivalTarget(apron)} via ${route}${holdBack}, ${CS}.`,
        ),
        [
          fit(apron, 'Rollziel'),
          ...taxiRules(inbound.route),
          ...(crossing ? [holdShort, runway(crossing.runway)] : []),
        ],
        undefined,
        crossing ? [crossing.runway] : undefined,
      );
    }
    case 'aTaxiToCross':
      return action(
        'Bis zum Rollhalt rollen',
        `Deine Rollfreigabe endet vor Piste ${crossing.runway}.`,
        [wave('taxi', `Rollen und vor Piste ${crossing.runway} halten`)],
      );
    case 'aPark':
      return action('Abstellen', 'Rolle bis zum zugewiesenen Ziel.', [
        wave('park', `Rollen ${arrivalTarget(apron)} und abstellen`),
      ]);

    case 'dTune':
      return tune('GND');
    case 'dCall':
      return initial('GND', `at ${p.apron}`);
    case 'dRequest':
      return radio(
        'Rollen zum Abflug erbitten',
        'Nenne Muster, Position, Flugregeln, gewünschte Ausflugroute und ATIS-Kennung.',
        atk(stationName('GND'), stationName('GND')),
        w(
          `${CS}, ${f.aircraft}, Position ${p.apron}, VFR über ${p.name}, Information ${f.atis}, erbitte Rollen.`,
          `${CS}, ${f.aircraft}, position ${p.apron}, VFR via ${p.name}, information ${f.atis}, request taxi.`,
        ),
        [
          R('Flugzeugmuster', f.aircraft),
          R('Flugregeln', 'VFR'),
          fit(p.apron, 'Position'),
          fit(p.name, 'gewünschte Ausflugroute'),
          R('ATIS-Kennung', `Information ${f.atis}`, `Info ${f.atis}`),
          R('Rollwunsch', 'erbitte rollen', 'request taxi'),
        ],
      );
    case 'dOffer':
      return radio(
        'Piste für den Abflug akzeptieren?',
        'Die angebotene Piste ist für deinen Abflug geeignet.',
        atk(
          `können Sie einen Abflug von Piste ${rw} akzeptieren?`,
          `can you accept a departure from runway ${rw}?`,
        ),
        w(`Positiv, ${CS}.`, `Affirm, ${CS}.`),
        [R('Zustimmung', 'positiv', 'affirm')],
      );
    case 'dTaxi':
    case 'dRetaxi': {
      const plan = taxiSegments();
      const holdBack = crossing
        ? w(`, halte vor Piste ${crossing.runway}`, `, holding short of runway ${crossing.runway}`)
        : '';
      const nh = s.changed ? f.revisedQnh : f.qnh;
      return radio(
        'Rollfreigabe zum Rollhalt',
        `${s.node === 'dRetaxi' ? `Aktueller Standort: ${s.position}. ` : ''}Lies Piste und Rollwege in der richtigen Reihenfolge zurück. Lies jede Halteanweisung mit der zugehörigen Piste zurück.`,
        `${CS}, ${taxiText(plan)} QNH ${nh}.`,
        w(
          `Rolle zum Rollhalt ${holdLabel()}${via(plan.route)}${holdBack}, QNH ${nh}, ${CS}.`,
          `Taxi to holding point ${holdLabelEn()}${via(plan.route)}${holdBack}, QNH ${nh}, ${CS}.`,
        ),
        [
          runway(),
          holdingPointRule,
          ...taxiRules(plan.route),
          ...(crossing ? [holdShort, runway(crossing.runway)] : []),
          q(nh),
        ],
        undefined,
        crossing ? [rw, crossing.runway] : [rw],
      );
    }
    case 'dTaxiChange':
      return radio(
        'Rollwegänderung',
        'Bestätige das Anhalten und lies die neue Piste und das QNH zurück.',
        atk(
          `halten Sie Position. Erwarten Sie Piste ${p.altRunway}, QNH ${f.revisedQnh}.`,
          `hold position. Expect runway ${p.altRunway}, QNH ${f.revisedQnh}.`,
        ),
        w(
          `Halte, erwarte Piste ${p.altRunway}, QNH ${f.revisedQnh}, ${CS}.`,
          `Holding, expect runway ${p.altRunway}, QNH ${f.revisedQnh}, ${CS}.`,
        ),
        [holdPosition, runway(p.altRunway), q(f.revisedQnh)],
        undefined,
        [p.altRunway],
      );
    case 'dTaxiMove':
      return action(
        'Rollfreigabe ausführen',
        crossing
          ? `Deine Rollfreigabe endet vor Piste ${crossing.runway}.`
          : `Deine Rollfreigabe führt zum Rollhalt Piste ${rw}.`,
        [
          wave(
            'taxi',
            crossing
              ? `Rollen und vor Piste ${crossing.runway} halten`
              : `Zum Rollhalt Piste ${rw} rollen`,
          ),
          wave(
            'early',
            crossing ? 'Piste gleich überqueren' : 'Auf die Piste rollen',
            'Die Rollfreigabe berechtigt nicht dazu, eine Piste zu befahren.',
          ),
        ],
      );
    case 'dGroundAtHold': {
      if (crossing) {
        return radio(
          'Halten vor der Piste melden',
          `Du hältst vor Piste ${crossing.runway}.`,
          undefined,
          w(
            `${CS}, halte vor Piste ${crossing.runway}.`,
            `${CS}, holding short of runway ${crossing.runway}.`,
          ),
          [holdShort, runway(crossing.runway)],
          undefined,
          [crossing.runway],
        );
      }
      return radio(
        'Rollhalt melden',
        `Du erreichst den Rollhalt für Piste ${rw}.`,
        undefined,
        w(`${CS}, Rollhalt ${holdLabel()}.`, `${CS}, holding point ${holdLabelEn()}.`),
        [holdingPointRule, runway()],
        undefined,
        [rw],
      );
    }
    case 'dGroundHandoff':
      return ev.monitorTower && !crossing ? monitor('TWR') : handoff('TWR');
    case 'dTowerMonitored':
      return action(
        'Turm meldet sich',
        'Du hast nur zugehört. Der Turm ruft dich jetzt.',
        [wave('heard', 'Funkspruch gehört')],
        { atc: atk(`${stationName('TWR')}.`, `${stationName('TWR')}.`) },
      );
    case 'dTowerTune':
      return ev.monitorTower && !crossing
        ? { ...tune('TWR'), prompt: 'Schalte zum Turm und höre zu, ohne zu rufen.' }
        : tune('TWR');
    case 'dCrossCall': {
      const first = (s.crossingIndex ?? 0) === 0;
      const prefix = first ? `${stationName('TWR')}, ` : '';
      return radio(
        'Halt vor kreuzender Piste melden',
        'Melde, vor welcher Piste du hältst.',
        undefined,
        w(
          `${prefix}${CS}, halte vor Piste ${crossing.runway}.`,
          `${prefix}${CS}, holding short of runway ${crossing.runway}.`,
        ),
        [...(first ? [apt('TWR')] : []), runway(crossing.runway), holdShort],
        undefined,
        [crossing.runway],
      );
    }
    case 'dCrossHold':
      return radio(
        'Vor der Piste halten',
        'Der Turm hat die Überquerung noch nicht freigegeben.',
        atk(
          `halten Sie vor Piste ${crossing.runway}, Verkehr auf der Piste.`,
          `hold short of runway ${crossing.runway}, traffic on the runway.`,
        ),
        w(
          `Halte vor Piste ${crossing.runway}, ${CS}.`,
          `Holding short of runway ${crossing.runway}, ${CS}.`,
        ),
        [holdShort, runway(crossing.runway)],
        undefined,
        [crossing.runway],
      );
    case 'dCrossWait':
      return waitAction(
        'Vor der Piste halten',
        `Piste ${crossing.runway} ist noch nicht zur Überquerung freigegeben.`,
        `Warte auf die ausdrückliche Freigabe zum Überqueren der Piste ${crossing.runway}.`,
      );
    case 'dCrossSight':
      return radio(
        'Verkehr an der Querung',
        'Blick nach draußen: Das gemeldete Luftfahrzeug ist erkennbar.',
        atk(
          `${crossDeparting ? 'abfliegender' : 'landender'} Verkehr Piste ${crossing.runway}, ${crossTraffic}. Haben Sie den Verkehr in Sicht?`,
          `${crossDeparting ? 'departing' : 'landing'} traffic runway ${crossing.runway}, ${crossTraffic}. Do you have the traffic in sight?`,
        ),
        w(`Verkehr in Sicht, ${CS}.`, `Traffic in sight, ${CS}.`),
        [R('Verkehr in Sicht', 'verkehr in sicht', 'traffic in sight')],
      );
    case 'dCross': {
      const conditional = s.crossSight === true && s.crossingTraffic.clearsAt > s.simSeconds;
      return radio(
        'Pistenüberquerung',
        'Lies die überquerte Piste, den Meldeauftrag und gegebenenfalls die gesamte Bedingung zurück.',
        atk(
          `${conditional ? `${crossCondition}, ` : ''}überqueren Sie Piste ${crossing.runway}${conditional ? ', dahinter' : ''}, melden Sie verlassen.`,
          `${conditional ? `${crossCondition}, ` : ''}cross runway ${crossing.runway}${conditional ? ', behind' : ''}, report vacated.`,
        ),
        w(
          `${conditional ? `${crossCondition}, ` : ''}${conditional ? 'überquere' : 'Überquere'} Piste ${crossing.runway}${conditional ? ', dahinter' : ''}, ${vacatedAck}, ${CS}.`,
          `${conditional ? `${crossCondition}, ` : ''}${conditional ? 'cross' : 'Cross'} runway ${crossing.runway}${conditional ? ', behind' : ''}, ${vacatedAck}, ${CS}.`,
        ),
        [
          runway(crossing.runway),
          R('Überqueren', 'überqueren', 'überquere', 'cross', 'crossing'),
          R('Verlassen melden', vacatedAck),
          ...(conditional
            ? [R('Bedingung', crossCondition), R('Schlussbedingung', 'dahinter', 'behind')]
            : []),
        ],
        undefined,
        [crossing.runway],
      );
    }
    case 'dCrossConditionalWait':
      return waitAction(
        'Bedingung vor der Querung',
        'Warte, bis das gesichtete Luftfahrzeug passiert hat und der Querungsweg frei ist.',
        'Die bedingte Freigabe gilt noch nicht.',
      );
    case 'dCrossMove':
      return action(
        'Piste überqueren',
        'Melde die Piste erst nach dem vollständigen Überqueren frei.',
        [
          wave('cross', `Piste ${crossing.runway} vollständig überqueren`),
          wave(
            'early',
            'Schon vor dem Überqueren Piste frei melden',
            'Die Piste ist in der Simulation noch nicht überquert.',
          ),
        ],
      );
    case 'dCrossReport':
      return radio(
        'Piste verlassen melden',
        'Melde genau die Piste, die du gerade überquert hast.',
        undefined,
        w(
          `${CS}, Piste ${crossing.runway} verlassen.`,
          `${CS}, runway ${crossing.runway} vacated.`,
        ),
        [runway(crossing.runway), R('Piste verlassen', 'verlassen', 'vacated')],
        undefined,
        [crossing.runway],
      );
    case 'dCrossContinue': {
      const remaining = crossLeg.beyond;
      if (nextCrossing) {
        const rwNext = nextCrossing.runway;
        return radio(
          'Weiterrollen und vor der nächsten Piste halten',
          'Lies Rollweg und Halteanweisung zurück. Die erste Freigabe gilt nicht für diese Piste.',
          atk(
            `weiter${via(remaining)}, halten Sie vor Piste ${rwNext}.`,
            `continue${via(remaining)}, hold short of runway ${rwNext}.`,
          ),
          w(
            `Weiter${via(remaining)}, halte vor Piste ${rwNext}, ${CS}.`,
            `Continue${via(remaining)}, holding short of runway ${rwNext}, ${CS}.`,
          ),
          [...taxiRules(remaining), holdShort, runway(rwNext)],
          undefined,
          [rwNext],
        );
      }
      if (inbound)
        return radio(
          'Zum Rollziel weiterrollen',
          'Bestätige Ziel und verbleibenden Rollweg.',
          atk(
            `weiter ${arrivalTarget(apron)}${via(remaining)}.`,
            `continue ${arrivalTarget(apron)}${via(remaining)}.`,
          ),
          w(
            `Weiter ${arrivalTarget(apron)}${via(remaining)}, ${CS}.`,
            `Continue ${arrivalTarget(apron)}${via(remaining)}, ${CS}.`,
          ),
          [fit(apron, 'Rollziel'), ...taxiRules(remaining)],
        );
      return radio(
        'Zum Startrollhalt weiterrollen',
        'Bestätige die Piste und den verbleibenden Rollweg.',
        atk(
          `weiter zum Rollhalt ${holdLabel()}${via(remaining)}.`,
          `continue to holding point ${holdLabelEn()}${via(remaining)}.`,
        ),
        w(
          `Weiter zum Rollhalt ${holdLabel()}${via(remaining)}, ${CS}.`,
          `Continue to holding point ${holdLabelEn()}${via(remaining)}, ${CS}.`,
        ),
        [runway(), ...taxiRules(remaining), holdingPointRule],
        undefined,
        [rw],
      );
    }
    case 'dCrossRoll':
      return action(
        'Weiterrollen',
        nextCrossing
          ? `Rolle nur bis vor Piste ${nextCrossing.runway}.`
          : inbound
            ? 'Die Piste ist verlassen; du rollst zum zugewiesenen Ziel.'
            : 'Die Piste ist verlassen; du rollst zum zugewiesenen Rollhalt.',
        [
          wave(
            'taxi',
            nextCrossing
              ? `Vor Piste ${nextCrossing.runway} halten`
              : inbound
                ? `Rollen ${arrivalTarget(apron)} und abstellen`
                : `Zum Rollhalt Piste ${rw} rollen`,
          ),
        ],
      );
    case 'dReady': {
      const first = outbound.crossings.length === 0 && !ev.monitorTower;
      const prefix = first ? `${stationName('TWR')}, ` : '';
      return radio(
        'Abflugbereitschaft melden',
        'Melde die Piste und deine Abflugbereitschaft.',
        undefined,
        w(
          `${prefix}${CS}, Rollhalt ${holdLabel()}, abflugbereit.`,
          `${prefix}${CS}, holding point ${holdLabelEn()}, ready for departure.`,
        ),
        [
          holdingPointRule,
          runway(),
          R('Abflugbereitschaft', 'abflugbereit', 'ready for departure', 'ready'),
          ...(first ? [apt('TWR')] : []),
        ],
        undefined,
        [rw],
      );
    }
    case 'dSvfrAsk':
      return radio(
        'Sonder-VFR beantragen',
        'Sonder-VFR aus Pilotensicht möglich · außerhalb der Kontrollzone VFR möglich.',
        atk(
          `Wetteränderung, Flugplatzsicht ${ev.wx.visibility} Meter, Hauptwolkenuntergrenze ${ev.wx.ceiling} Fuß über Grund. Abflug nach VFR derzeit nicht möglich.`,
          `weather change, visibility ${ev.wx.visibility} metres, ceiling ${ev.wx.ceiling} feet above aerodrome. VFR departure not available.`,
        ),
        w(
          `${CS}, erbitte Sonder-VFR zum Verlassen der Kontrollzone über ${p.name}.`,
          `${CS}, request special VFR to leave the control zone via ${p.name}.`,
        ),
        [svfrRule, fit(p.name, 'Ausflugroute'), R('Antrag', 'erbitte', 'request')],
      );
    case 'dSvfrDelay':
      return radio(
        'Sonder-VFR verzögert',
        'Bestätige die Halteanweisung.',
        atk(
          'Sonder-VFR derzeit nicht möglich, halten Sie Position, erwarten Sie Verzögerung.',
          'special VFR not available at present, hold position, expect delay.',
        ),
        w(`Halte, ${CS}.`, `Holding, ${CS}.`),
        [holdPosition],
      );
    case 'dSvfrWait':
      return waitAction(
        'Am Rollhalt warten',
        'Sonder-VFR ist noch nicht genehmigt.',
        'Weder Sonder-VFR noch der Start sind freigegeben.',
      );
    case 'dSvfrClear': {
      const route = departureRoute,
        profile = ev.svfrProfile;
      const reportInner = reportsEchoTwoOnDeparture(s);
      const reportAtc = reportInner
        ? w(
            `${p.first} und das Verlassen der Kontrollzone`,
            `${p.first} and leaving the control zone`,
          )
        : w('das Verlassen der Kontrollzone', 'leaving the control zone');
      const reportBack = w('Verlassen der Kontrollzone', 'leaving the control zone');
      const reportAckText =
        reportInner && !profile
          ? w(`${p.first} und ${reportBack}`, `${p.first} and ${reportBack}`)
          : reportBack;
      const extra = profile
        ? w(
            ` Nach dem Abheben steigen Sie ${profile.straightSeconds} Sekunden geradeaus. Erreichen Sie vor dem Eindrehen auf die Route mindestens ${profile.turnAltitude} Fuß. Überfliegen Sie ${p.first} zwischen ${profile.minAtPoint} und ${profile.maxAtPoint} Fuß.`,
            ` After departure climb straight ahead for ${profile.straightSeconds} seconds. Reach at least ${profile.turnAltitude} feet before turning onto the cleared route. Cross ${p.first} between ${profile.minAtPoint} and ${profile.maxAtPoint} feet.`,
          )
        : '';
      const extraBack = profile
        ? w(
            ` Nach dem Abheben steige ich ${profile.straightSeconds} Sekunden geradeaus. Drehe frühestens auf ${profile.turnAltitude} Fuß auf die Route ein, ${p.first} zwischen ${profile.minAtPoint} und ${profile.maxAtPoint} Fuß.`,
            ` After departure climb straight ahead for ${profile.straightSeconds} seconds. Turn onto the cleared route at or above ${profile.turnAltitude} feet, ${p.first} between ${profile.minAtPoint} and ${profile.maxAtPoint} feet.`,
          )
        : '';
      return radio(
        'Sonder-VFR-Freigabe',
        'Lies die Route und alle Auflagen zurück. Die separate Startfreigabe fehlt noch.',
        atk(
          `verlassen Sie die Kontrollzone Sonder-VFR ${route}, bleiben Sie auf oder unter ${inAlt} Fuß.${extra} Melden Sie ${reportAtc}.`,
          `leave the control zone special VFR ${route}, remain at or below ${inAlt} feet.${extra} Report ${reportAtc}.`,
        ),
        w(
          `Verlasse die Kontrollzone Sonder-VFR ${route}, bleibe auf oder unter ${inAlt} Fuß.${extraBack} ${reportAckText}, ${CS}.`,
          `Leave the control zone special VFR ${route}, remain at or below ${inAlt} feet.${extraBack} ${reportAckText}, ${CS}.`,
        ),
        [
          svfrRule,
          fit(route, 'Ausflugroute'),
          R('Höhenbegrenzung', inAlt),
          R('Auf oder unter', 'auf oder unter', 'at or below'),
          ...(profile
            ? [
                R(
                  'Zeit geradeaus',
                  `${profile.straightSeconds} Sekunden`,
                  `${profile.straightSeconds} seconds`,
                ),
                R('Höhe für die Kurve', profile.turnAltitude),
                R(
                  'Höhenfenster',
                  `${profile.minAtPoint} und ${profile.maxAtPoint}`,
                  `${profile.minAtPoint} and ${profile.maxAtPoint}`,
                ),
              ]
            : []),
          ...(reportInner ? [reportAck(p.first)] : []),
          reportAck('Verlassen der Kontrollzone', 'leaving the control zone'),
        ],
      );
    }
    case 'dSquawk':
      return radio(
        'Transpondercode zuweisen',
        'Lies den Transpondercode zurück.',
        atk(`Squawk ${f.squawk}.`, `Squawk ${f.squawk}.`),
        `Squawk ${f.squawk}, ${CS}.`,
        [sq],
      );
    case 'dTraffic':
      return visChoice(true);
    case 'dHold':
      return radio(
        'Vor der Piste halten',
        'Lies die Halteanweisung mit Piste zurück.',
        atk(
          `halten Sie vor Piste ${rw}, ${x.traffic ? 'Verkehr im Endanflug' : runwayReason}.`,
          `hold short of runway ${rw}, ${x.traffic ? 'traffic on final' : runwayReason}.`,
        ),
        w(`Halte vor Piste ${rw}, ${CS}.`, `Holding short of runway ${rw}, ${CS}.`),
        [holdShort, runway()],
        undefined,
        [rw],
      );
    case 'dHoldWait':
      return waitAction(
        'Am Rollhalt',
        x.traffic
          ? 'Das gemeldete Luftfahrzeug braucht die Piste.'
          : 'Die Startpiste ist noch nicht verfügbar.',
        'Die Piste darf ohne Aufroll- oder Startfreigabe nicht befahren werden.',
      );
    case 'dConditional': {
      // The single aircraft was identified in dTraffic before this clearance.
      const condition = w('hinter landendem Verkehr', 'behind landing traffic');
      return radio(
        'Konditionelles Aufrollen',
        'Lies Bedingung, Aufrollfreigabe, Piste und die wiederholte Bedingung zurück.',
        atk(
          `${condition}, rollen Sie zum Abflugpunkt Piste ${rw}, dahinter.`,
          `${condition}, line up runway ${rw}, behind.`,
        ),
        w(
          `Hinter landendem Verkehr, rolle zum Abflugpunkt Piste ${rw}, dahinter, ${CS}.`,
          `Behind landing traffic, lining up runway ${rw}, behind, ${CS}.`,
        ),
        [R('Bedingung', condition), R('Schlussbedingung', 'dahinter', 'behind'), lineUp, runway()],
        'Freigabe und Sichtkontakt reichen nicht: erst hinter genau diesem Luftfahrzeug aufrollen.',
        [rw],
      );
    }
    case 'dConditionalAck':
      return action(
        'Rücklesen bestätigt',
        'Die Bedingung gilt erst nach dem Passieren.',
        [wave('ack', 'Bestätigung gehört')],
        { atc: atk('korrekt.', 'correct.') },
      );
    case 'dWaitTraffic':
      return action(
        'Bedingung noch nicht erfüllt',
        `Gemeldeter Verkehr: ${ev.ground.name}. Die Bedingung gilt erst nach dem Passieren.`,
        [
          wave('wait', tickLabel),
          wave(
            'early',
            'Jetzt schon aufrollen',
            'Die Bedingung gilt erst, nachdem der identifizierte Verkehr passiert hat.',
          ),
        ],
      );
    case 'dRunwayWait':
      return waitAction(
        'Startfreigabe abwarten',
        'Der Verkehr ist vorbeigeflogen, die Piste ist aber noch nicht für den Start verfügbar.',
        'Aufrollen ist keine Startfreigabe.',
      );
    case 'dLine':
      return radio(
        'Unbedingtes Aufrollen',
        'Lies das Aufrollen zurück. Es ist keine Startfreigabe.',
        atk(`rollen Sie zum Abflugpunkt Piste ${rw}.`, `line up runway ${rw}.`),
        w(`Rolle zum Abflugpunkt Piste ${rw}, ${CS}.`, `Lining up runway ${rw}, ${CS}.`),
        [lineUp, runway()],
        undefined,
        [rw],
      );
    case 'dLineMove':
      return action('Aufrollen', 'Du darfst jetzt aufrollen, aber noch nicht starten.', [
        wave('line', `Auf Piste ${rw} aufrollen und halten`),
        wave(
          'early',
          'Startlauf beginnen',
          'Aufrollen und Starten brauchen getrennte Freigaben, wenn der Start noch nicht freigegeben ist.',
        ),
      ]);
    case 'dDepartureRoute':
    case 'dTakeoff': {
      const separate = s.node === 'dDepartureRoute';
      const assigned = separate || (!x.svfr && !s.departureRouteIssued);
      const reportHere = assigned && reportsEchoTwoOnDeparture(s);
      const height = separate
        ? w(`steigen Sie auf ${inAlt} Fuß, `, `climb to ${inAlt} feet, `)
        : '';
      const heightBack = separate ? w(`Steige auf ${inAlt} Fuß, `, `Climb to ${inAlt} feet, `) : '';
      const routeDe = assigned ? `${height}verlassen Sie die Kontrollzone ${departureRoute}` : '';
      const routeEn = assigned ? `${height}leave the control zone ${departureRoute}` : '';
      const routeBack = assigned
        ? `${heightBack}${w(separate ? 'verlasse' : 'Verlasse', separate ? 'leave' : 'Leave')} ${w('die Kontrollzone', 'the control zone')} ${departureRoute}`
        : '';
      const routeRules = assigned
        ? [fit(departureRoute, 'Ausflugroute'), ...(separate ? [R('Steighöhe', inAlt)] : [])]
        : [];
      const reportPart = reportHere ? w(`, melden Sie ${p.first}`, `, report ${p.first}`) : '';
      const ack = reportHere ? `, ${p.first}` : '';
      if (separate)
        return radio(
          'Abfluganweisung · noch keine Startfreigabe',
          'Die Anweisung gilt nach dem Abheben, erlaubt aber noch keinen Start.',
          atk(
            `nach dem Abheben ${routeDe}${reportPart}.`,
            `after departure ${routeEn}${reportPart}.`,
          ),
          `${routeBack}${ack}, ${CS}.`,
          [...routeRules, ...(reportHere ? [reportAck(p.first)] : [])],
        );
      if (pendingCall) return notUnderstood(atk(`… Piste ${rw}, …`, `… runway ${rw}, …`));
      const birds = ev.birds
        ? w('achten Sie auf Vögel am Pistenende. ', 'caution birds at the end of the runway. ')
        : '';
      return radio(
        s.cancelled ? 'Neue Startfreigabe' : 'Startfreigabe',
        'Lies Piste und Startfreigabe sowie alle neu erteilten Flugweg-Anweisungen zurück, nicht den Wind oder den Vogelhinweis.',
        atk(
          `${assigned ? `${routeDe}${reportPart}. ` : ''}${birds}Wind ${currentWind} Grad, ${f.windSpeed} Knoten, Piste ${rw}, Start frei.`,
          `${assigned ? `${routeEn}${reportPart}. ` : ''}${birds}wind ${currentWind} degrees, ${f.windSpeed} knots, runway ${rw}, cleared for take-off.`,
        ),
        `${routeBack ? `${routeBack}${ack}. ` : ''}${w(`Piste ${rw}, Start frei`, `Runway ${rw}, cleared for take-off`)}, ${CS}.`,
        [runway(), takeoff, ...routeRules, ...(reportHere ? [reportAck(p.first)] : [])],
        undefined,
        [rw],
      );
    }
    case 'dBeforeRoll':
      return action(
        'Vor dem Startlauf',
        'Startfreigabe liegt vor; der Startlauf hat noch nicht begonnen.',
        [wave('prepare', 'Startlauf vorbereiten')],
      );
    case 'dTakeoffMove':
      return action(
        'Startlauf beginnen',
        'Die Startfreigabe ist bestätigt. Die nächste Lage wird beim Beginn des Startlaufs ausgewertet.',
        [wave('roll', `Startlauf auf Piste ${rw} beginnen`)],
      );
    case 'dTakeoffRoll':
      return action('Im Startlauf', 'Während des Startlaufs kann sich die Pistenlage ändern.', [
        wave('airborne', 'Start beenden und in den Abflug übergehen'),
      ]);
    case 'dCancel':
      return radio(
        'Startfreigabe aufgehoben',
        'Halte vor Beginn des Startlaufs und bestätige die Anweisung.',
        atk(
          'halten Sie Position, Startfreigabe aufgehoben, ich wiederhole, Startfreigabe aufgehoben, Hindernis auf der Piste.',
          'hold position, cancel take-off, I say again, cancel take-off, obstacle on the runway.',
        ),
        w(`Halte, ${CS}.`, `Holding, ${CS}.`),
        [R('Position halten', 'halte', 'halte position', 'holding', 'holding position')],
      );
    case 'dCancelWait':
      return action(
        'Start nicht mehr freigegeben',
        'Die vorherige Startfreigabe ist aufgehoben. Du kannst warten oder die Übung ohne Abflug beenden.',
        [
          wave('wait', 'Halten, auf neue Startfreigabe warten'),
          wave('finish', 'Start nicht durchführen und Übung beenden'),
          wave(
            'early',
            'Mit der vorherigen Freigabe starten',
            'Die vorherige Startfreigabe ist aufgehoben.',
          ),
        ],
      );
    case 'dReject':
      return radio(
        'Startabbruch im Startlauf',
        'Der Startlauf läuft. Bestätige das sofortige Anhalten.',
        atk(
          `sofort anhalten, ${CS}, sofort anhalten.`,
          `stop immediately, ${CS}, stop immediately.`,
        ),
        w(`Halte an, ${CS}.`, `Stopping, ${CS}.`),
        [R('Sofort anhalten bestätigen', 'halte an', 'stopping')],
      );
    case 'dRejectHold':
      return action(
        'Stillstand auf der Piste',
        'Der Start ist abgebrochen. Die Position bleibt besetzt, bis der Turm einen Abrollweg anweist.',
        [
          wave('wait', 'Halten und Abrollanweisung abwarten'),
          wave(
            'early',
            'Mit der alten Startfreigabe erneut starten',
            'Der Start wurde abgebrochen. Die alte Freigabe gilt nicht mehr.',
          ),
        ],
      );
    case 'dRejectExit':
      return radio(
        'Nach Startabbruch abrollen',
        'Lies den Abrollweg und die Meldeanweisung zurück.',
        atk(
          `wenden Sie auf der Piste und verlassen Sie über ${exit}, melden Sie Piste verlassen.`,
          `backtrack on the runway and vacate via ${exit}, report vacated.`,
        ),
        w(
          `Wende auf der Piste und verlasse über ${exit}. ${vacatedAck}, ${CS}.`,
          `Backtrack on the runway and vacate via ${exit}. ${vacatedAck}, ${CS}.`,
        ),
        [
          R('Wenden auf der Piste', 'wende auf der piste', 'backtrack on the runway'),
          fit(exit, 'Abrollweg'),
          R('Verlassen melden', vacatedAck),
        ],
      );
    case 'dRejectMove':
      return action(
        'Startpiste räumen',
        'Die Rückkehr zum Vorfeld wird hier nicht weiter simuliert.',
        [wave('vacate', `Piste über ${exit} vollständig verlassen`)],
      );
    case 'dRejectReport':
      return radio(
        'Piste frei melden',
        'Melde, dass die Startpiste vollständig verlassen ist.',
        undefined,
        w(`${CS}, Piste ${rw} verlassen.`, `${CS}, runway ${rw} vacated.`),
        [runway(), R('Piste verlassen', 'verlassen', 'vacated')],
        undefined,
        [rw],
      );
    case 'dRightRequest':
      return radio(
        'Rechtskurve erbitten',
        'Du bist abgehoben. Erbitte die Rechtskurve, bevor du auf die Route eindrehst.',
        undefined,
        w(`${CS}, erbitte Rechtskurve.`, `${CS}, request right turn.`),
        [R('Rechtskurve erbitten', 'erbitte Rechtskurve', 'request right turn')],
      );
    case 'dRightApproved':
      return radio(
        'Rechtskurve genehmigt',
        'Bestätige die Genehmigung, dann folgst du der freigegebenen Route.',
        atk('Rechtskurve genehmigt.', 'right turn approved.'),
        w(`Rechtskurve genehmigt, ${CS}.`, `Right turn approved, ${CS}.`),
        [R('Rechtskurve', 'Rechtskurve genehmigt', 'right turn approved')],
      );
    case 'dSvfrStraight':
      return action(
        'Sonder-VFR · Geradeaus steigen',
        `Zunächst ${ev.svfrProfile.straightSeconds} Sekunden geradeaus; erst ab ${ev.svfrProfile.turnAltitude} Fuß auf die Route eindrehen.`,
        [
          wave('fly', 'Vorgegebenen Geradeausflug ausführen'),
          wave('early', 'Jetzt schon eindrehen', 'Zeit- und Höhenauflage sind noch nicht erfüllt.'),
        ],
      );
    case 'dClimb':
      return action(
        'Abflugroute fliegen',
        `Fliege auf der freigegebenen Route ${p.name} zur nächsten Meldung.`,
        [wave('fly', 'Freigegebene Abflugroute fliegen')],
      );
    case 'dReportFirst':
      return posReport(`${p.first} auf Anweisung melden`, p.first, inAlt);
    case 'dReportLast':
      return x.svfr
        ? radio(
            'Verlassen der Kontrollzone melden',
            'Melde am Ausflugpunkt Position, Höhe und das Verlassen der Kontrollzone.',
            undefined,
            w(
              `${CS}, ${exitAt}, ${inAlt} Fuß, Kontrollzone verlassen.`,
              `${CS}, ${exitAt}, ${inAlt} feet, control zone vacated.`,
            ),
            [
              fit(exitAt),
              R('Höhe', inAlt),
              R(
                'Kontrollzone verlassen',
                'kontrollzone verlassen',
                'verlasse die kontrollzone',
                'control zone vacated',
                'leaving the control zone',
              ),
            ],
          )
        : posReport('Ausflugpunkt melden', exitAt, inAlt);
    case 'dNextPoint':
      return x.svfr
        ? action(
            'Weiter zum Ausflugpunkt',
            'Den bereits erteilten Meldeauftrag am Ausflugpunkt ausführen.',
            [wave('fly', `Weiter zu ${p.last} fliegen`)],
          )
        : radio(
            'Nächster Meldepunkt',
            'Bestätige den Meldeauftrag; die Positionsmeldung folgt beim Erreichen.',
            atk(`verstanden, melden Sie ${p.last}.`, `roger, report ${p.last}.`),
            `${p.last}, ${CS}.`,
            [reportAck(p.last)],
          );
    case 'dMonitorReset':
      return radio(
        'Squawk VFR',
        'Bestätige die Anweisung des Turms.',
        atk('Squawk VFR.', 'squawk VFR.'),
        `Squawk VFR, ${CS}.`,
        [R('Squawk VFR', 'Squawk VFR', 'Squawk 7000')],
      );
    case 'dMonitorFIS': {
      const fis = `${STATIONS.FIS} ${CHANNELS.FIS}`;
      return radio(
        'Langen Information abhören',
        'Lies die Anweisung zurück. Danach stellst du die Frequenz ein und hörst nur mit, ohne Langen Information zu rufen.',
        atk(`Monitor ${fis}.`, `monitor ${fis}.`),
        w(`Monitor ${fis}, ${CS}.`, `Monitoring ${fis}, ${CS}.`),
        [R('Monitor', 'Monitor', 'Monitoring'), R('Langen Information', STATIONS.FIS), freq('FIS')],
      );
    }
    case 'dListenFIS':
      return action(
        'Frequenz abhören',
        'Die Frequenz einstellen und mithören. Kein Erstanruf bei Langen Information.',
        [wave('monitor', 'Frequenz einstellen und mithören')],
      );
    case 'dLeave': {
      const vfr = s.squawk === '7000';
      return radio(
        'Frequenz verlassen',
        'Bestätige die Freigabe zum Verlassen der Frequenz und gegebenenfalls die Squawk-Anweisung.',
        atk(
          `${vfr ? 'verstanden, ' : 'verstanden, Squawk VFR, '}verlassen der Frequenz genehmigt.`,
          `${vfr ? 'roger, ' : 'roger, squawk VFR, '}approved to leave frequency.`,
        ),
        w(
          `${vfr ? '' : 'Squawk VFR, '}verlasse die Frequenz, ${CS}.`,
          `${vfr ? '' : 'Squawk VFR, '}leaving frequency, ${CS}.`,
        ),
        [
          ...(vfr ? [] : [R('Squawk VFR', 'Squawk VFR', 'Squawk 7000')]),
          R(
            'Frequenz verlassen',
            'verlasse die frequenz',
            'verlassen der frequenz genehmigt',
            'leaving frequency',
            'approved to leave frequency',
          ),
        ],
      );
    }
    case 'dOff':
      return action(
        'Ende des Funkablaufs',
        'Die Freigabe zum Verlassen der Frequenz liegt vor. Der Simulator spielt keinen Anschlussfunk ab.',
        [wave('leave', 'Frequenz verlassen und Simulation beenden')],
      );
    case 'end':
      return {
        kind: 'complete',
        title: s.result,
        prompt: 'Die Auswertung zeigt deine Selbsteinschätzung.',
      };
    default:
      throw new Error(`Unbekannter Simulationszustand: ${s.node}`);
  }
}
export function advance(s, requested) {
  // Reject inadmissible commands centrally, not only at the UI. Text grading is handled by the UI before sending.
  const frame = frameFor(s);
  if (frame.kind === 'complete') return s;
  if (
    frame.kind === 'radio' &&
    requested !== 'send' &&
    (!frame.alternate || requested !== frame.alternate.command)
  )
    return s;
  if (frame.kind === 'tune' && requested !== 'tune') return s;
  if (frame.kind === 'action' && !frame.choices?.some((c) => c.id === requested && !c.reject))
    return s;
  const f = s.flight,
    x = f.plan,
    p = f.profile,
    ev = f.events,
    rw = s.runway;
  const inbound = isArrival(s) ? arrivalPlan(s) : null;
  const outbound = inbound ? null : departurePlan(s);
  const crossLeg = crossingLegAt(s, inbound ?? outbound);
  const crossing = crossLeg?.edge.crossing;
  const nextCrossing = (inbound ?? outbound)?.crossings[(s.crossingIndex ?? 0) + 1]?.edge.crossing;
  const exit = inbound?.exit ?? outbound?.hold;
  const apronPosition = inbound?.target ?? `Position ${p.apron}`;
  const patch = (node, extra = {}) => ({ ...s, node, ...extra });
  const clock = s.simSeconds;
  const tick = clock + 15;
  const waitFor = (node, extra = {}) =>
    patch(tick >= s.waitUntil ? node : s.node, {
      simSeconds: tick,
      ...(tick >= s.waitUntil ? extra : {}),
    });
  if (hasRepeat(s)) return patch(s.node, { repeated: true, simSeconds: clock + 5 }); // No incomplete clearance takes effect.
  const arrivalRoute = () =>
    x.svfr ? 'aSvfrRequest' : ev.entrySeconds ? 'aDelay' : arrivingDirect(s) ? 'aDirect' : 'aEntry';
  // The inquiry never changes the clearance or the next operational step.
  const askStatus = (next, kind, extra = {}, details = {}) =>
    ev.inquiry === kind && !s.statusAsked
      ? patch('statusQuery', {
          ...extra,
          statusAsked: true,
          statusQuery: { kind, next, ...details },
        })
      : patch(next, extra);
  const arriveInitial = (at = clock) => {
    const next = ev.ident ? 'aIdent' : arrivalRoute();
    if (ev.inquiry !== 'air-position' || s.statusAsked) return patch(next, { simSeconds: at });
    const progress =
      (1 + Math.floor(seeded(`${f.config.seed}|arrival|position-offset`)() * 2)) * 60;
    const minutes = f.brief.minutes - progress / 60;
    return askStatus(
      next,
      'air-position',
      {
        inboundProgressSeconds: progress,
        simSeconds: at + progress,
        position: `${minutes} Minuten ${f.brief.side} von ${p.point} · außerhalb der Kontrollzone`,
      },
      { minutes },
    );
  };
  const noLanding = 'Keine Landefreigabe';
  const patternNode = () => (ev.orbit && !ev.sequenceTraffic ? 'aOrbit' : 'aPattern');
  const trafficNode = () => (x.traffic ? 'aTraffic' : patternNode());
  const afterPoint = () =>
    ev.entryWithPattern
      ? beginPattern(false)
      : patch(x.change && !s.changed ? 'aChange' : ev.placeQuestion ? 'aPlace' : trafficNode(), {
          clearance: noLanding,
        });
  const travelToThreshold = (traffic) =>
    Math.ceil((3600 * traffic.miles) / (traffic.wake ? 135 : 90));
  const groundTraffic = () => {
    if (s.trafficPassAt) return { trafficPassAt: s.trafficPassAt, runwayFreeAt: s.runwayFreeAt };
    const travelAlongRunway = Math.ceil(
      (ev.groundPassDistance * 3600) / (ev.ground.wake ? 120 : 65),
    );
    const trafficPassAt = clock + travelToThreshold(ev.ground) + travelAlongRunway;
    return { trafficPassAt, runwayFreeAt: trafficPassAt + ev.groundRollout + ev.releaseBuffer };
  };
  const toFinal = (seconds) =>
    patch('aFinalReport', {
      position: `Endanflug · Piste ${rw}`,
      altitude: '',
      simSeconds: clock + seconds,
    });
  const bundledForThisPass = s.pass === 1 && ev.entryWithPattern;
  const needsIntermediate =
    !bundledForThisPass &&
    (s.conditionalPattern || s.rerouted || (!s.afterOrbit && ev.approach === 'downwind'));
  const beginPattern = (intermediate) => {
    const finalAt = clock + (intermediate ? 105 : 60);
    const background = ev.runwaySeconds ? finalAt - ev.runwayLead + ev.runwaySeconds : 0;
    return patch('aFly', {
      clearance: `${bundledForThisPass ? 'Zugewiesene Platzrunde' : 'Zugewiesener Anflug'} · ${intermediate ? (ev.reportBase && !s.goCircuit ? 'Queranflug' : 'Gegenanflug') : 'Endanflug'} melden`,
      altitude: s.clearedAltitude ?? f.altitude,
      localRunwayClearsAt: Math.max(background, x.go ? finalAt + 45 : 0),
    });
  };
  const checkRunwayOnFinal = (at, extra = {}) => {
    const freeAt =
      s.pass === 1
        ? Math.max(at, s.localRunwayClearsAt, s.followingUntil)
        : Math.max(at, s.runwayFreeAt);
    // A virtual checkpoint, not a real-world minimum or separation standard.
    if (x.unstable && s.pass === 1)
      return patch('aPilotGo', { ...extra, clearance: noLanding, runwayFreeAt: freeAt });
    return freeAt > at
      ? patch('aContinue', {
          ...extra,
          waitUntil: freeAt,
          decisionAt: at + 30,
          runwayFreeAt: freeAt,
        })
      : patch('aLand', { ...extra, runwayFreeAt: freeAt });
  };
  const atHold = `Rollhalt Piste ${rw}`;
  const crossingTrafficAt = (spec, at, index) => {
    const window = index === 0 ? ev.crossingWindow : ev.nextCrossingWindow;
    if (!spec) return {};
    const prior = s.stripTraffic ?? {};
    const traffic = Object.hasOwn(prior, spec.strip)
      ? prior[spec.strip]
      : !window
        ? null
        : (() => {
            const occupiedFrom = Math.max(0, at - window.lead);
            return {
              strip: spec.strip,
              occupiedFrom,
              clearsAt: occupiedFrom + window.duration,
              name: index === 0 ? ev.ground.name : ev.nextCrossingTraffic.name,
              movement: ev.crossTrafficMovement[index],
            };
          })();
    return { crossingTraffic: traffic, stripTraffic: { ...prior, [spec.strip]: traffic } };
  };
  const pattern = () => patch(patternNode(), { clearance: noLanding });
  const seenTraffic = () =>
    ev.conditionalPattern && ev.towerSeesAirTraffic ? 'aConditionalPattern' : 'aFollow';
  const taxiAfterCall = () => patch(ev.offerRunway && !x.change ? 'dOffer' : 'dTaxi');
  const approach = () =>
    patch('aRejoin', {
      pass: s.pass + 1,
      position: 'Durchstarten · in der Luft',
      altitude: '',
      clearance: 'Keine Landefreigabe',
      simSeconds: clock + 60,
      waitUntil: 0,
      sequence: false,
      conditionalPattern: false,
      afterOrbit: false,
      turnReportAssigned: false,
      followingUntil: 0,
      incursionAt: 0,
      runwayFreeAt: Math.max(clock + 60, s.runwayFreeAt),
    });
  const readyToTakeoff = () =>
    x.traffic ? 'dTraffic' : x.delay && !x.svfr ? 'dHold' : x.explicitLineup ? 'dLine' : 'dTakeoff';
  const afterSvfr = () =>
    patch(ev.departSquawk && s.squawk !== f.squawk ? 'dSquawk' : readyToTakeoff());
  const afterReady = () =>
    x.svfr ? patch('dSvfrAsk') : ev.departInstructions ? patch('dDepartureRoute') : afterSvfr();
  switch (s.node) {
    case 'statusQuery':
      return patch(s.statusQuery.next, { statusQuery: undefined });
    case 'atis':
      return patch(isArrival(s) ? 'aTune' : 'dTune');
    case 'aTune':
      return patch('aCall', { station: 'TWR' });
    case 'aCall':
      return patch('aRequest');
    case 'aRequest':
      return ev.radioBusySeconds ? patch('aStandby') : arriveInitial();
    case 'aStandby':
      return arriveInitial(clock + ev.radioBusySeconds);
    case 'aIdent':
      return patch(arrivalRoute(), ev.ident === 'code' ? { squawk: f.squawk } : {});
    case 'aDirect':
      return patch('aDirectFly', {
        clearance: 'Direkt Echo 1 · außerhalb der Kontrollzone bleiben',
      });
    case 'aDirectFly':
      return patch('aOutsidePoint', {
        position: `${p.point} · außerhalb der Kontrollzone`,
        altitude: f.brief.altitude,
        simSeconds: Math.max(clock, f.brief.minutes * 60),
      });
    case 'aOutsidePoint':
      return patch('aEntry');
    case 'aSvfrRequest':
      return patch(ev.entrySeconds ? 'aDelay' : 'aEntry');
    case 'aDelay': {
      const at = clock + f.brief.minutes * 60 - (s.inboundProgressSeconds ?? 0);
      return patch('aOutside', {
        position: `Vor ${p.point} · außerhalb der Kontrollzone`,
        simSeconds: at,
        waitUntil: at + ev.entrySeconds,
        clearance: 'Außerhalb der Kontrollzone bleiben',
      });
    }
    case 'aOutside':
      return requested === 'divert' ? patch('aDivert') : waitFor('aEntry');
    case 'aDivert':
      return patch('end', {
        clearance: 'Beendet',
        result: 'Anflug abgebrochen · außerhalb der Kontrollzone',
      });
    case 'aEntry':
      return patch('aEnter', {
        qnh: f.qnh,
        squawk: f.squawk,
        clearedAltitude: ev.entryMode === 'heading' ? '1800' : f.altitude,
        clearance: `${x.svfr ? 'Sonder-VFR · ' : ''}${ev.entryMode === 'heading' ? `Einflug Steuerkurs ${ev.entryHeading}` : `Einflug über ${p.name}`}`,
      });
    case 'aEnter': {
      if (!arrivingDirect(s))
        return patch('aReportPoint', {
          position: `${p.point} · Einflug`,
          altitude: s.clearedAltitude,
          simSeconds: Math.max(clock, f.brief.minutes * 60),
        });
      const entered = {
        position: `${p.last} · in der Kontrollzone`,
        altitude: s.clearedAltitude,
        simSeconds: clock + 240,
      };
      return ev.echoTwo ? patch('aEchoReport', entered) : { ...afterPoint(), ...entered };
    }
    case 'aReportPoint':
      return ev.echoTwo ? patch('aEchoInstruction') : afterPoint();
    case 'aEchoInstruction':
      return patch('aEchoFly', { clearance: `Weiter über ${p.last} · Meldung erwartet` });
    case 'aEchoFly':
      return patch('aEchoReport', {
        position: `${p.last} · in der Kontrollzone`,
        simSeconds: clock + 240,
      });
    case 'aEchoReport':
      return afterPoint();
    case 'aPlace':
      return patch(trafficNode());
    case 'aTraffic': {
      const search =
        requested === 'looking' && !x.visible && !ev.negativeContact && ev.air.contactAfter > 0;
      const sightAt = search ? clock + ev.air.contactAfter : 0;
      if (!ev.sequenceTraffic) {
        // Crossing traffic is not the aircraft ahead. Report later sight if it comes
        // into view while still nearby, without inventing a holding instruction.
        return sightAt && ev.air.contactAfter <= 30
          ? patch('aSightReport', { simSeconds: sightAt, arrivalSightAt: sightAt })
          : pattern();
      }
      const thresholdAt = clock + travelToThreshold(ev.air);
      const arrivalTrafficVacatedAt = thresholdAt + ev.airRollout;
      const extra = {
        arrivalTrafficThresholdAt: thresholdAt,
        arrivalTrafficVacatedAt,
        arrivalSightAt: sightAt,
        followingUntil: arrivalTrafficVacatedAt + (ev.air.wake ? 90 : 15),
      };
      return patch(requested === 'seen' ? seenTraffic() : 'aSpacing', extra);
    }
    case 'aSightReport':
      return ev.sequenceTraffic
        ? patch(seenTraffic(), { arrivalSightAt: 0, waitUntil: 0 })
        : patch(patternNode(), { arrivalSightAt: 0, clearance: noLanding });
    case 'aFollow':
      return patch('aPattern', { sequence: true, clearance: 'Nummer zwo · keine Landefreigabe' });
    case 'aSpacing':
      return patch('aSpacingWait', {
        clearance: 'Außerhalb des Endanflugs bleiben',
        waitUntil: clock + ev.spacingSeconds,
      });
    case 'aSpacingWait': {
      const sightAt = s.arrivalSightAt;
      if (
        sightAt > clock &&
        sightAt <= tick &&
        sightAt <= s.waitUntil &&
        sightAt < s.arrivalTrafficThresholdAt
      )
        return patch('aSightReport', { simSeconds: sightAt });
      return waitFor('aPattern', { clearance: 'Keine Landefreigabe', arrivalSightAt: 0 });
    }
    case 'aChange':
      return patch(ev.placeQuestion ? 'aPlace' : trafficNode(), {
        runway: p.altRunway,
        qnh: f.revisedQnh,
        changed: true,
        sequence: false,
        clearance: `Piste ${p.altRunway} erwartet · keine Landefreigabe`,
      });
    case 'aOrbit':
      return patch('aOrbitMove', {
        clearance: `Rechter Vollkreis, danach rechter Queranflug · keine Landefreigabe`,
      });
    case 'aOrbitMove': {
      const joinAt = clock + 120;
      return patch('aFly', {
        position: 'Vollkreis beendet',
        afterOrbit: true,
        simSeconds: joinAt,
        localRunwayClearsAt: Math.max(
          ev.runwaySeconds ? joinAt + 60 - ev.runwayLead + ev.runwaySeconds : 0,
          x.go ? joinAt + 105 : 0,
        ),
      });
    }
    case 'aConditionalPattern':
      return patch('aWaitPattern', {
        waitUntil:
          clock + Math.min(ev.spacingSeconds, Math.max(0, s.arrivalTrafficThresholdAt - clock)),
        clearance: 'Bedingte Platzrundenanweisung · keine Landefreigabe',
      });
    case 'aWaitPattern': {
      if (tick < s.waitUntil) return patch(s.node, { simSeconds: tick });
      return patch('aFly', {
        conditionalPattern: true,
        sequence: true,
        simSeconds: tick,
        localRunwayClearsAt: Math.max(
          ev.runwaySeconds ? tick + 105 - ev.runwayLead + ev.runwaySeconds : 0,
          x.go ? tick + 150 : 0,
        ),
        clearance: 'Zugewiesene Platzrunde · keine Landefreigabe',
      });
    }
    case 'aPattern': {
      if (!s.rerouted && ev.approach === 'direct' && ev.unable)
        return patch('aPattern', {
          rerouted: true,
          clearance: 'Alternativen Anflug abwarten · keine Landefreigabe',
        });
      return beginPattern(needsIntermediate);
    }
    case 'aRejoin':
      return patch('aFlyFinal', {
        clearance: 'Zugewiesener Gegenanflug · Endanflug melden',
        altitude: s.clearedAltitude ?? f.altitude,
        turnReportAssigned: false,
      });
    case 'aFly':
      return needsIntermediate
        ? patch('aIntermediate', {
            position: `${ev.reportBase && !s.goCircuit ? 'Queranflug' : 'Gegenanflug'} · Piste ${rw}`,
            simSeconds: clock + 60,
          })
        : toFinal(60);
    case 'aIntermediate':
      return patch('aContinueFinal');
    case 'aContinueFinal':
      return patch('aFlyFinal', {
        clearance: 'Endanflug zugewiesen · keine Landefreigabe',
        turnReportAssigned: ev.turnReport,
      });
    case 'aFlyFinal': {
      const duration = s.pass > 1 ? 120 : 45;
      return s.turnReportAssigned
        ? patch('aTurnReport', {
            position: `Eindrehen in den Endanflug · Piste ${rw}`,
            simSeconds: clock + duration - 10,
          })
        : toFinal(duration);
    }
    case 'aTurnReport':
      return patch('aReachFinal');
    case 'aReachFinal':
      return checkRunwayOnFinal(clock + 10, {
        position: `Endanflug · Piste ${rw}`,
        altitude: '',
        simSeconds: clock + 10,
      });
    case 'aFinalReport':
      return checkRunwayOnFinal(clock);
    case 'aContinue':
      return patch('aLater', { clearance: 'Anflug fortsetzen · keine Landefreigabe' });
    case 'aFinalAgain':
      return s.simSeconds >= s.waitUntil
        ? patch('aLand')
        : patch('aLater', { finalReminded: true });
    case 'aLater': {
      if (requested === 'go') return approach();
      if (tick >= s.waitUntil && s.waitUntil <= s.decisionAt)
        return patch('aLand', { simSeconds: s.waitUntil });
      if (tick >= s.decisionAt) return patch('aGo', { simSeconds: s.decisionAt });
      if (ev.finalReminder && !s.finalReminded) return patch('aFinalAgain', { simSeconds: tick });
      return patch('aLater', { simSeconds: tick });
    }
    case 'aGo':
    case 'aGoLate':
    case 'aPilotGo': {
      const rejoin = approach();
      return hasGoCircuit(s)
        ? {
            ...rejoin,
            node: 'aIntermediate',
            goCircuit: true,
            position: `Rechter Gegenanflug · Piste ${rw}`,
            simSeconds: clock + 105,
          }
        : rejoin;
    }
    case 'aLand':
      return patch('aLandDecision', {
        groundHandoffGiven: canBundleGround(s),
        clearance: `Landefreigabe · Piste ${rw}`,
        incursionAt: x.late && s.pass === 1 ? clock + ev.incursionAfter : 0,
      });
    case 'aLandDecision': {
      if (requested === 'go') return approach();
      if (s.incursionAt > clock && s.incursionAt < clock + 30)
        return patch('aGoLate', {
          simSeconds: s.incursionAt,
          runwayFreeAt: s.incursionAt + 60,
          clearance: 'Keine Landefreigabe',
        });
      return patch('aExitInstr', {
        position: `Auf Piste ${rw} · ausgerollt`,
        clearance: 'Keine Rollfreigabe',
        simSeconds: clock + 40,
      });
    }
    case 'aExitInstr':
      return patch(s.groundHandoffGiven || ev.lateGroundHandoff ? 'aVacate' : 'aGroundHandoff', {
        clearance: `Piste über ${exit} verlassen`,
      });
    case 'aVacate':
      return patch(s.groundHandoffGiven ? 'aGroundTune' : 'aVacatedReport', {
        position: `Piste ${rw} verlassen · ${exit}`,
        groundNode: inbound.from,
        clearance: 'Piste geräumt · keine Rollfreigabe',
      });
    case 'aVacatedReport':
      return patch('aGroundHandoff');
    case 'aGroundHandoff':
      return patch(ev.lateGroundHandoff ? 'aGroundTune' : 'aVacate', { groundHandoffGiven: true });
    case 'aGroundTune':
      return patch('aGroundCall', { station: 'GND' });
    case 'aGroundCall':
      return patch(ev.groundStandby ? 'aGroundStandby' : 'aGroundRequest');
    case 'aGroundStandby':
      return patch('aGroundRequest', { simSeconds: clock + 15 });
    case 'aGroundRequest':
      return patch('aTaxiIn');
    case 'aTaxiIn':
      return crossing
        ? patch('aTaxiToCross', { clearance: `Halten vor Piste ${crossing.runway}` })
        : patch('aPark', { clearance: `Rollen · Ziel ${apronPosition}` });
    case 'aTaxiToCross': {
      const holdAt = clock + routeSeconds(inbound.toHold);
      return patch('dGroundAtHold', {
        groundNode: inbound.toHold.at(-1)?.to ?? s.groundNode,
        position: `Vor Piste ${crossing.runway} · ${crossing.hold}`,
        simSeconds: holdAt,
        ...crossingTrafficAt(crossing, holdAt, 0),
      });
    }
    case 'aPark':
      return s.groundNode !== inbound.from
        ? s
        : patch('end', {
            position: `${apronPosition} · abgestellt`,
            groundNode: inbound.to,
            clearance: 'Beendet',
            result: 'Anflug abgeschlossen',
            simSeconds: clock + routeSeconds(inbound.route),
          });
    case 'dTune':
      return patch('dCall', { station: 'GND' });
    case 'dCall':
      return ev.groundStandby ? patch('dGroundStandby') : patch('dRequest');
    case 'dGroundStandby':
      return patch('dRequest', { simSeconds: clock + 15 });
    case 'dRequest':
      return taxiAfterCall();
    case 'dOffer':
      return patch('dTaxi');
    case 'dTaxi': {
      if (x.change && !s.changed) {
        const first = outbound.route[0];
        // Do not invent a connection between the course routes. If there is no
        // shared segment, make the change before the aircraft starts taxiing.
        const common = departurePlan(s, p.altRunway).route[0];
        const rolled = !first.crossing && first.to === common.to;
        return patch('dTaxiChange', {
          groundNode: rolled ? first.to : s.groundNode,
          qnh: f.qnh,
          position: rolled ? `Auf Rollweg ${first.via[0]}` : s.position,
          simSeconds: rolled ? clock + first.seconds : clock,
          clearance: `Rollen zum Rollhalt Piste ${rw}`,
        });
      }
      return patch('dTaxiMove', {
        qnh: f.qnh,
        clearance: crossing
          ? `Halten vor Piste ${crossing.runway}`
          : `Rollen zum Rollhalt Piste ${rw}`,
      });
    }
    case 'dTaxiChange':
      return patch('dRetaxi', {
        changed: true,
        runway: p.altRunway,
        qnh: f.revisedQnh,
        clearance: 'Position halten · neue Rollfreigabe abwarten',
      });
    case 'dRetaxi':
      return patch('dTaxiMove', {
        clearance: crossing
          ? `Halten vor Piste ${crossing.runway}`
          : `Rollen zum Rollhalt Piste ${rw}`,
      });
    case 'dTaxiMove': {
      const plan = departurePlan(s, rw, s.groundNode);
      const holdAt = clock + routeSeconds(plan.toHold);
      return patch('dGroundAtHold', {
        groundNode: plan.toHold.at(-1)?.to ?? s.groundNode,
        position: crossing ? `Vor Piste ${crossing.runway} · ${crossing.hold}` : atHold,
        simSeconds: holdAt,
        ...crossingTrafficAt(crossing, holdAt, 0),
      });
    }
    case 'dGroundAtHold':
      return patch('dGroundHandoff');
    case 'dGroundHandoff':
      return patch('dTowerTune');
    case 'dTowerTune':
      return patch(crossing ? 'dCrossCall' : ev.monitorTower ? 'dTowerMonitored' : 'dReady', {
        station: 'TWR',
      });
    case 'dTowerMonitored':
      return { ...afterReady(), simSeconds: clock + 8 };
    case 'dCrossCall': {
      const traffic = s.crossingTraffic;
      return traffic?.strip === crossing.strip &&
        traffic.occupiedFrom < clock + crossLeg.edge.seconds &&
        clock < traffic.clearsAt
        ? ev.crossConditional &&
          ev.towerSeesGroundTraffic &&
          traffic.occupiedFrom <= clock &&
          traffic.clearsAt > clock
          ? patch('dCrossSight', { waitUntil: traffic.clearsAt })
          : patch('dCrossHold', { waitUntil: traffic.clearsAt })
        : patch('dCross');
    }
    case 'dCrossHold':
      return patch('dCrossWait', { clearance: `Halten vor Piste ${crossing.runway}` });
    case 'dCrossWait':
      return waitFor('dCross');
    case 'dCrossSight':
      return patch('dCross', { crossSight: true });
    case 'dCross':
      return s.crossSight && clock < s.crossingTraffic.clearsAt
        ? patch('dCrossConditionalWait', {
            clearance: 'Bedingte Überquerungsfreigabe · noch nicht wirksam',
            waitUntil: s.crossingTraffic.clearsAt,
          })
        : patch('dCrossMove', { clearance: `Piste ${crossing.runway} überqueren` });
    case 'dCrossConditionalWait':
      return waitFor('dCrossMove', { clearance: `Piste ${crossing.runway} überqueren` });
    case 'dCrossMove': {
      const traffic = s.crossingTraffic;
      const blocked =
        traffic?.strip === crossing.strip &&
        clock < traffic.clearsAt &&
        clock + crossLeg.edge.seconds > traffic.occupiedFrom;
      if (
        s.groundNode !== crossLeg.edge.from ||
        s.clearance !== `Piste ${crossing.runway} überqueren` ||
        blocked
      )
        return s;
      return patch('dCrossReport', {
        position: `Piste ${crossing.runway} verlassen`,
        groundNode: crossLeg.edge.to,
        clearance: 'Überquerung abgeschlossen',
        simSeconds: clock + crossLeg.edge.seconds,
      });
    }
    case 'dCrossReport':
      return patch('dCrossContinue');
    case 'dCrossContinue':
      return patch('dCrossRoll', {
        clearance: nextCrossing
          ? `Halten vor Piste ${nextCrossing.runway}`
          : inbound
            ? `Rollen · Ziel ${apronPosition}`
            : `Weiterrollen zum Rollhalt ${outbound.hold}`,
      });
    case 'dCrossRoll': {
      const groundNode = crossLeg.beyond.at(-1)?.to ?? s.groundNode;
      const simSeconds = clock + routeSeconds(crossLeg.beyond);
      if (!nextCrossing && inbound)
        return patch('end', {
          position: `${apronPosition} · abgestellt`,
          groundNode,
          simSeconds,
          clearance: 'Beendet',
          result: 'Anflug abgeschlossen',
        });
      if (!nextCrossing)
        return patch('dReady', {
          position: atHold,
          groundNode,
          simSeconds,
          crossingTraffic: null,
          crossSight: false,
          waitUntil: 0,
        });
      const crossingIndex = (s.crossingIndex ?? 0) + 1;
      return patch('dCrossCall', {
        position: `Vor Piste ${nextCrossing.runway} · ${nextCrossing.hold}`,
        groundNode,
        simSeconds,
        crossingIndex,
        ...crossingTrafficAt(nextCrossing, simSeconds, crossingIndex),
        crossSight: false,
        waitUntil: 0,
      });
    }
    case 'dReady':
      return afterReady();
    case 'dDepartureRoute':
      return { ...afterSvfr(), departureRouteIssued: true };
    case 'dSquawk':
      return patch(readyToTakeoff(), { squawk: f.squawk });
    case 'dSvfrAsk':
      return patch(ev.svfrDelay ? 'dSvfrDelay' : 'dSvfrClear');
    case 'dSvfrDelay':
      return patch('dSvfrWait', {
        clearance: `Halten vor Piste ${rw}`,
        waitUntil: clock + ev.svfrDelay,
      });
    case 'dSvfrWait':
      return waitFor('dSvfrClear');
    case 'dSvfrClear':
      return { ...afterSvfr(), clearance: `Sonder-VFR über ${p.name} · keine Startfreigabe` };
    case 'dTraffic':
      return patch(
        requested === 'seen' && ev.towerSeesGroundTraffic ? 'dConditional' : 'dHold',
        groundTraffic(),
      );
    case 'dHold':
      return patch('dHoldWait', {
        clearance: `Halten vor Piste ${rw}`,
        waitUntil: Math.max(clock + ev.groundSeconds, s.runwayFreeAt),
      });
    case 'dHoldWait':
      return waitFor('dLine');
    case 'dConditional':
      return patch('dConditionalAck', {
        clearance: 'Bedingte Aufrollfreigabe · noch nicht wirksam',
        waitUntil: s.trafficPassAt,
      });
    case 'dConditionalAck':
      return patch('dWaitTraffic');
    case 'dWaitTraffic':
      return waitFor('dLineMove', {
        clearance: `${ev.ground.name} passiert · auf Piste ${rw} aufrollen`,
      });
    case 'dLine':
      return patch('dLineMove', { clearance: `Aufrollen · Piste ${rw}` });
    case 'dLineMove':
      return patch(clock + 15 < s.runwayFreeAt ? 'dRunwayWait' : 'dTakeoff', {
        position: `Auf Abflugpunkt · Piste ${rw}`,
        clearance: 'Aufgerollt · keine Startfreigabe',
        simSeconds: clock + 15,
        waitUntil: s.runwayFreeAt,
      });
    case 'dRunwayWait':
      return waitFor('dTakeoff');
    case 'dTakeoff': {
      const takeoffRollAt = clock + ev.takeoffPrepareSeconds;
      const takeoffHazardAt =
        x.cancel && !s.cancelled
          ? takeoffRollAt - ev.hazardOffset
          : x.abort
            ? takeoffRollAt + ev.hazardOffset
            : 0;
      return patch('dBeforeRoll', {
        clearance: `Startfreigabe · Piste ${rw}`,
        takeoffRollAt,
        takeoffHazardAt,
        departureRouteIssued: true,
      });
    }
    case 'dBeforeRoll':
      return s.takeoffHazardAt > clock && s.takeoffHazardAt < s.takeoffRollAt
        ? patch('dCancel', {
            clearance: 'Startfreigabe aufgehoben',
            cancelled: true,
            simSeconds: s.takeoffHazardAt,
          })
        : patch('dTakeoffMove', { simSeconds: s.takeoffRollAt });
    case 'dCancel':
      return patch('dCancelWait', { waitUntil: clock + ev.groundSeconds });
    case 'dCancelWait':
      return requested === 'finish'
        ? patch('end', {
            result: 'Übung ohne Start beendet',
            clearance: 'Startfreigabe aufgehoben',
          })
        : waitFor('dTakeoff');
    case 'dTakeoffMove':
      return patch('dTakeoffRoll', { position: `Piste ${rw} · Startlauf` });
    case 'dTakeoffRoll':
      return s.takeoffHazardAt > clock && s.takeoffHazardAt < clock + 25
        ? patch('dReject', {
            simSeconds: s.takeoffHazardAt,
            clearance: 'Startfreigabe aufgehoben · sofort anhalten',
          })
        : askStatus(
            ev.svfrProfile ? 'dSvfrStraight' : departureRightTurn(s) ? 'dRightRequest' : 'dClimb',
            'heading',
            {
              simSeconds: clock + 25,
              position:
                ev.svfrProfile || departureRightTurn(s) || ev.inquiry === 'heading'
                  ? 'Nach dem Abheben'
                  : `In der Luft · über ${p.name}`,
              clearance: departureRightTurn(s)
                ? 'Rechtskurve noch nicht genehmigt'
                : `Freigegebener Ausflug über ${p.name}`,
              altitude: ev.svfrProfile ? '' : s.flight.altitude,
            },
            { heading: rw.slice(0, 2) + '0' },
          );
    case 'dReject':
      return patch('dRejectHold', {
        position: `Piste ${rw} · Startlauf gestoppt`,
        simSeconds: clock + 10,
      });
    case 'dRejectHold':
      return patch('dRejectExit');
    case 'dRejectExit':
      return patch('dRejectMove', { clearance: `Piste über ${exit} verlassen` });
    case 'dRejectMove':
      return patch('dRejectReport', {
        position: `Piste ${rw} verlassen · ${exit}`,
        groundNode: outbound.route.at(-1).to,
        clearance: 'Piste geräumt',
        simSeconds: clock + 30,
      });
    case 'dRejectReport':
      return patch('end', {
        result: 'Startabbruch abgeschlossen · kein Abflug',
        clearance: 'Beendet',
      });
    case 'dRightRequest':
      return patch('dRightApproved');
    case 'dRightApproved':
      return patch('dClimb', { clearance: `Rechtskurve genehmigt · über ${p.name}` });
    case 'dSvfrStraight':
      return patch('dClimb', {
        position: `Geradeausflug abgeschlossen · zur Route ${p.name} eindrehen`,
        altitude: String(ev.svfrProfile.turnAltitude),
        simSeconds: clock + ev.svfrProfile.straightSeconds,
      });
    case 'dClimb': {
      const reportInner = reportsEchoTwoOnDeparture(s);
      return patch(reportInner ? 'dReportFirst' : 'dReportLast', {
        position: `${reportInner ? p.first : departurePoint(s)} · Ausflugroute`,
        altitude: f.altitude,
        simSeconds: clock + (reportInner ? 120 : 360),
      });
    }
    case 'dReportFirst':
      return patch('dNextPoint');
    case 'dNextPoint':
      return patch('dReportLast', {
        position: `${p.last} · Ausflugroute`,
        simSeconds: clock + 240,
      });
    case 'dReportLast':
      return patch(
        ev.monitorFIS ? (s.squawk === '7000' ? 'dMonitorFIS' : 'dMonitorReset') : 'dLeave',
        { position: `${departurePoint(s)} · Kontrollzone verlassen` },
      );
    case 'dMonitorReset':
      return patch('dMonitorFIS', { squawk: '7000' });
    case 'dMonitorFIS':
      return patch('dListenFIS', { clearance: `Monitor ${STATIONS.FIS} ${CHANNELS.FIS}` });
    case 'dListenFIS':
      return patch('end', {
        station: 'FIS',
        result: 'Abflug abgeschlossen',
        clearance: 'Hörbereitschaft',
      });
    case 'dLeave':
      return patch('dOff', { squawk: '7000', clearance: 'Frequenz verlassen genehmigt' });
    case 'dOff':
      return patch('end', { station: 'OUT', result: 'Abflug abgeschlossen', clearance: 'Beendet' });
    default:
      throw new Error(`Fehlender Übergang für ${s.node}`);
  }
}
