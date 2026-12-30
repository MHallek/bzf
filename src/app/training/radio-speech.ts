import type { Lang } from '../app.models';
const alphabet =
  'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-Ray Yankee Zulu'.split(
    ' ',
  );
const digits = {
  de: 'null eins zwo drei vier fünf sechs sieben acht neun'.split(' '),
  en: 'zero one two tree four fife six seven eight niner'.split(' '),
};
export function spokenRadio(text: string, lang: Lang): string {
  const de = lang === 'de';
  const spell = (s: string) =>
    [...s].map((c) => alphabet[c.toUpperCase().charCodeAt(0) - 65]).join(' ');
  const number = (s: string) => [...s].map((c) => digits[lang][Number(c)]).join(' ');
  const altitude = (s: string) => {
    const n = Number(s);
    return n % 100 || n < 100
      ? number(s)
      : [
          n >= 1000
            ? `${de && n < 2000 ? 'ein' : number(String(Math.floor(n / 1000)))} ${de ? 'tausend' : 'thousand'}`
            : '',
          n % 1000 ? `${number(String((n % 1000) / 100))} ${de ? 'hundert' : 'hundred'}` : '',
        ]
          .filter(Boolean)
          .join(' ');
  };
  return (
    text
      .replace(
        /\b(Zeit|met report time) (\d{4}) UTC\b/gi,
        (_, label: string, n: string) => `${label} ${number(n)} UTC`,
      )
      .replace(
        /\b(Runway in use|Betriebspiste) (\d{2})\b/gi,
        (_, label: string, n: string) => `${label} ${number(n)}`,
      )
      .replace(/\bD-[A-Z]{4}\b/g, (code) => spell(code.replace('-', '')))
      .replace(
        /\b(aus|von|nach|from|to) (ED[A-Z]{2})\b/g,
        (_, preposition: string, airportCode: string) => `${preposition} ${spell(airportCode)}`,
      )
      .replace(
        /\b(1\d\d)[.,](\d{3})\b/g,
        (_, a: string, b: string) =>
          `${number(a)} ${de ? 'Komma' : 'decimal'} ${number(b.endsWith('00') ? b[0] : b)}`,
      )
      .replace(
        /\b(\d{2})([LRC])\b/g,
        (_, n: string, side: string) =>
          `${number(n)} ${side === 'C' ? 'Center' : side === 'R' ? (de ? 'rechts' : 'right') : de ? 'links' : 'left'}`,
      )
      .replace(
        /\b(Piste|runway) (\d{2})\b/gi,
        (_, label: string, n: string) => `${label} ${number(n)}`,
      )
      .replace(/\b(QNH|Squawk) (\d{3,4})\b/gi, (_, label: string, n: string) => {
        const isQnh = label.toUpperCase() === 'QNH';
        const useThousands = isQnh ? n === '1000' : /^[1-7]000$/.test(n);
        const name = isQnh ? (de ? 'Ku En Ha' : 'Q N H') : label;
        return `${name} ${useThousands ? altitude(n) : number(n)}`;
      })
      .replace(
        /\b(\d{3,4}) (and|und) (?=\d{3,4} (?:Fuß|feet|Meter|metres)(?![\p{L}\p{N}]))/giu,
        (_, n: string, conjunction: string) => `${altitude(n)} ${conjunction} `,
      )
      .replace(/Köln\/Bonn/g, 'Köln Bonn')
      .replace(
        /\b(\d{3,4}) (Fuß|feet|Meter|metres)(?![\p{L}\p{N}])/giu,
        (_, n: string, unit: string) => `${altitude(n)} ${unit}`,
      )
      .replace(
        /\b(Wind|Heading|Steuerkurs) (\d{3})\b/gi,
        (_, label: string, n: string) => `${label} ${number(n)}`,
      )
      .replace(
        /\b(\d{1,2}) (Knoten|knots)\b/gi,
        (_, n: string, unit: string) => `${number(n)} ${unit}`,
      )
      .replace(
        /\b(\d) (Meile|Meilen|mile|miles)\b/gi,
        (_, n: string, unit: string) => `${number(n)} ${unit}`,
      )
      // Clock positions are spoken as a whole (zehn Uhr, elf Uhr), not digit by digit.
      .replace(/\b2 Uhr\b/g, (match) => (de ? 'zwo Uhr' : match))
      .replace(
        /\b(Sierra|Echo|November|Kilo|Tango|Delta|Alfa|Alpha|Bravo|Foxtrot) ([0-9])\b/g,
        (_, name: string, n: string) => `${name} ${number(n)}`,
      )
  );
}
