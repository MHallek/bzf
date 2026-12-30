// Personal fixed arrival brief. This is training data, not an operational route guide.
export const ECHO_ARRIVAL = Object.freeze({
  callsign: 'D-KEMH', aircraft: 'SF25C', persons: 1, origin: 'EDLC', rules: 'VFR',
  minutes: 5, point: 'Echo 1', side: 'östlich', sideEn: 'east', altitude: '1900',
  intent: 'zur Landung', intentEn: 'for landing',
});

export const ECHO_DEPARTURE = Object.freeze({
  callsign:'D-KEMH', aircraft:'SF25C', route:'Echo',
});

// Curated radio exercises from the user's BZF course notes, not operational
// EDDK routes. The choices below are tied to specific positions: do not infer
// new transitions by joining paths with the same spoken taxiway name.
const edge = (from,to,via,seconds,crossing) => ({from,to,via,seconds,...(crossing?{crossing}:{})});
// A crossing has a stable location ID and a separate physical runway ID.
const CROSSINGS = {
  alpha: { runway:'06', strip:'06/24', hold:'Alfa' },
  alpha3: { runway:'13L', strip:'13L/31R', hold:'Alfa 3' },
  bravoPapa: { runway:'13R', strip:'13R/31L', hold:'Bravo' },
  papaCharlie: { runway:'06', strip:'06/24', hold:'Papa' },
};
const across = (id,from,to,seconds=22,hold=CROSSINGS[id].hold,runway=CROSSINGS[id].runway) =>
  edge(from,to,[],seconds,{id,...CROSSINGS[id],hold,runway});
const ARRIVALS = {
  a3: { runway:'31R', exit:'Alfa 3', target:'GAT 3', via:['Alfa','Echo','Bravo'] },
  a3Named: { runway:'31R', exit:'Alfa 3', target:'GAT 3', via:['Alfa 3','Echo','Bravo'] },
  t2: { runway:'31L', exit:'Tango 2', target:'GAT 3', via:['Tango 2','Tango','Bravo'], correction:['Tango 2','Tango'] },
  papa: { runway:'31L', exit:'Papa', target:'GAT 3', via:['Papa','Bravo'] },
  bravo: { runway:'31L', exit:'Bravo', target:'GAT 3', via:['Bravo'] },
  hangar: { runway:'31L', exit:'Tango 2', target:'Hangar 3', via:['Tango 2','Tango'] },
};
export const ECHO_RUNWAYS = Object.freeze(['31R','31L']);
export const DEPARTURE_APRON = 'GAT 3';

export function arrivalGround(runway, preferred) {
  const id = ARRIVALS[preferred]?.runway===runway ? preferred : runway==='31R' ? 'a3' : 't2';
  const data=ARRIVALS[id];
  if (data.runway!==runway) throw new Error(`Kein Kursrollweg für Landepiste ${runway}`);
  const from=`vacated:${data.exit}`,to=data.target;
  const route=id==='papa'
    ? [edge(from,'arrival:hold:P',['Papa'],25),
       across('bravoPapa','arrival:hold:P','arrival:B',25,'Papa','31L'),
       edge('arrival:B',to,['Bravo'],25)]
    : [edge(from,to,data.via,25+15*data.via.length)];
  return { ...data,id,from,to,...splitGroundRoute(route) };
}

// Course exercise routes from GAT 3. Each crossing is a separate edge;
// a marked taxi route never serves as clearance to cross a runway.
const toBravo = () => edge(DEPARTURE_APRON,'course:B',['Bravo'],25);
const toPapa = () => across('bravoPapa','course:B','course:P',25);

export function departureGround(runway, from=DEPARTURE_APRON, variant='standard') {
  let hold, path;
  if(runway==='31R'){
    hold='Alfa 1';
    const approach=variant==='alpha'
      ? [toBravo(),edge('course:B','hold:A06',['Alfa'],40)]
      : [toBravo(),edge('course:B','course:T',['Tango'],30),edge('course:T','hold:A06',['Delta','Alfa'],45)];
    path=[...approach,across('alpha','hold:A06','course:A-south'),
      edge('course:A-south','hold:A1',['Alfa','Alfa 1'],40)];
  }else if(runway==='31L'){
    hold='Charlie';
    path=[toBravo(),toPapa(),edge('course:P','hold:P06',['Papa'],55),
      across('papaCharlie','hold:P06','course:P-south'),edge('course:P-south','hold:C31L',['Charlie'],45)];
  }else if(runway==='06'){
    hold='Papa';
    path=[toBravo(),toPapa(),edge('course:P','hold:P06',['Papa'],55)];
  }else if(runway==='24'){
    hold='Delta';
    path=[toBravo(),edge('course:B','hold:A3',['Echo','Alfa 3'],55),
      across('alpha3','hold:A3','course:D24',20),
      edge('course:D24','hold:D24',['Delta'],25)];
  }else if(runway==='13L'){
    hold='Alfa 7';
    // Training route on the parallel taxiway A; no unnecessary leg on E.
    path=[toBravo(),edge('course:B','hold:A7',['Alfa','Alfa 7'],70)];
  }else if(runway==='13R'){
    hold='Bravo';
    path=[toBravo()];
  }else throw new Error(`Kein Kursrollweg für Startpiste ${runway}`);
  // The destination may already have been reached on the shared Bravo segment.
  const start=path.findIndex(segment=>segment.from===from);
  if(start<0&&path.at(-1).to!==from) return null;
  return {hold,...splitGroundRoute(path.slice(start<0?path.length:start))};
}

function splitGroundRoute(route) {
  const indices=route.flatMap((segment,i)=>segment.crossing?[i]:[]);
  const crossings=indices.map((i,j)=>({
    edge:route[i], beyond:route.slice(i+1,indices[j+1]),
  }));
  return {route,crossings,crossing:crossings[0]?.edge??null,
    toHold:route.slice(0,indices[0]),beyond:crossings[0]?.beyond??[]};
}

export const TRAFFIC = [
  { name:'C172', wake:false }, { name:'PA28', wake:false }, { name:'DA40', wake:false },
  { name:'B737', wake:true }, { name:'A320', wake:true }, { name:'E190', wake:true },
];
export const APPROACH = {
  base: { left:['linken Queranflug','linker Queranflug','left base'], right:['rechten Queranflug','rechter Queranflug','right base'] },
  downwind: { left:['linken Gegenanflug','linker Gegenanflug','left downwind'], right:['rechten Gegenanflug','rechter Gegenanflug','right downwind'] },
  direct: { left:['geraden Endanflug','gerader Endanflug','straight-in final'], right:['geraden Endanflug','gerader Endanflug','straight-in final'] },
};
