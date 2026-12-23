// Liest das Booking-Doc und die Shows-Seite und rechnet daraus den Kalender aus.
const DAY = 86400000;
const MONATE = /^(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)$/i;

export const iso = (t) => new Date(t).toISOString().slice(0, 10);
function utc(y, m, d) {
  const t = Date.UTC(y, m - 1, d);
  const x = new Date(t);
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? t : null;
}
const jahrzahl = (s, fallback) => (s ? (s.length === 2 ? 2000 + +s : +s) : fallback);

export function kw(dateStr) {
  const t = new Date(dateStr + 'T00:00:00Z');
  const wd = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - wd);
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / DAY + 1) / 7);
}

// "14.5.-18.5." | "15-17.01." | "26.02 - 28.2.2027" | "12.10."
const J = '(\\d{4}|\\d{2})(?![\\d.])';
const BEREICH = `(\\d{1,2})\\.?(?:\\s?(\\d{1,2})\\b\\.?(?:\\s?${J})?)?\\s*(?:-|–|—|bis)\\s*(\\d{1,2})\\.\\s?(\\d{1,2})\\b\\.?(?:\\s?${J})?`;
const EINZEL = `(\\d{1,2})\\.\\s?(\\d{1,2})\\b\\.?(?:\\s?${J})?`;

export function daten(zeile, jahr) {
  const out = [];
  let fehler = false;
  const rest = zeile.replace(new RegExp(`${BEREICH}|${EINZEL}`, 'g'), (...m) => {
    let von, bis;
    if (m[4]) {
      const y2 = jahrzahl(m[6], jahr);
      bis = utc(y2, +m[5], +m[4]);
      von = utc(jahrzahl(m[3], y2), +(m[2] ?? m[5]), +m[1]);
      if (von && bis && von > bis && +m[2] === 12) {
        // Über Silvester: zählt vom Kalenderjahr in das Folgejahr
        if (m[6]) von = utc(y2 - 1, +m[2], +m[1]);
        else bis = utc(y2 + 1, +m[5], +m[4]);
      }
    } else {
      von = bis = utc(jahrzahl(m[9], jahr), +m[8], +m[7]);
    }
    if (von === null || bis === null || von > bis) fehler = true;
    else out.push({ von: iso(von), bis: iso(bis) });
    return ' ';
  });
  return { bereiche: out, rest, fehler };
}

export function parseDoc(text, jahr) {
  const abwesend = [], ausnahmen = [], hinweise = [], namen = [];
  let person = null;
  const melde = (z) => hinweise.push(`Nicht verstanden: „${z}“`);
  const leer = [];
  for (const roh of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const z = roh.replace(/^[\s*•·]+|^\s*-\s+/, '').trim();
    if (!z) continue;
    if (!/\d/.test(z)) {
      const name = z.replace(/:$/, '').trim();
      if (/^\p{Lu}[\p{L}-]+$/u.test(name) && !MONATE.test(name) && !/^(booking|kinder|kinderfrei)$/i.test(name)) {
        person = name;
        if (!namen.includes(name)) { namen.push(name); }
      } else if (!/verfügbar|nachfragen|^booking/i.test(z)) melde(z);
      continue;
    }
    const { bereiche, rest, fehler } = daten(z, jahr);
    if (!person || !bereiche.length || fehler || /\d/.test(rest.replace(/\d+\s*(uhr|h)\b/gi, ''))) {
      melde(person ? `${person}: ${z}` : z);
      if (!person || !bereiche.length) continue;
    }
    const notiz = rest.replace(/[()]/g, ' ').replace(/\s+/g, ' ').replace(/^[\s,;:&+-]+|[\s,;:&+-]+$/g, '').trim();
    const kinder = notiz.match(/^(kinderfrei|kinder)\b/i);
    for (const b of bereiche) {
      if (kinder) ausnahmen.push({ name: person, ...b, da: !/frei/i.test(kinder[1]) });
      else abwesend.push({ name: person, ...b, notiz, vielleicht: /ggf|evtl|eventuell|vielleicht|auch gehen/i.test(notiz) });
    }
  }
  for (const n of namen) if (![...abwesend, ...ausnahmen].some((a) => a.name === n)) leer.push(n);
  for (const n of leer) hinweise.push(`Für ${n} sind keine Termine eingetragen.`);
  abwesend.sort((a, b) => a.von.localeCompare(b.von));
  return { namen, abwesend, ausnahmen, hinweise };
}

// "Anna, Ben: gerade" – mehrere Regeln mit Semikolon trennen
export function parseKinderRegel(s) {
  const regeln = [];
  for (const teil of (s || '').split(/[;\n]/).map((x) => x.trim()).filter(Boolean)) {
    const m = teil.match(/^(.+?):\s*(gerade|ungerade)$/i);
    if (!m) throw new Error('KINDER_REGEL hat das falsche Format. Beispiel: "Anna, Ben: gerade"');
    for (const name of m[1].split(',').map((x) => x.trim()).filter(Boolean))
      regeln.push({ name, gerade: m[2].toLowerCase() === 'gerade' });
  }
  return regeln;
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const entities = (s) => s
  .replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);

export function parseShows(html, jahr) {
  const text = entities(html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br[^>]*>|<\/(p|div|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ''));
  const shows = [];
  let gefunden = 0;
  for (const roh of text.split('\n')) {
    const z = roh.replace(/[\s\u200b]+/g, ' ').trim();
    const m = z.match(/^(?:(\d{1,2})\.(?:(\d{1,2})\.)?\s*(?:-|–|\+|&|\/)\s*)?(\d{1,2})\.(\d{1,2})\.(\d{4})\s*(.*)$/);
    if (!m) continue;
    gefunden++;
    if (+m[5] !== jahr) continue;
    const bis = utc(+m[5], +m[4], +m[3]);
    const von = m[1] ? utc(+m[5], +(m[2] ?? m[4]), +m[1]) : bis;
    if (von === null || bis === null || von > bis) continue;
    const abgesagt = /\b(cancell?ed|abgesagt)\b/i.test(m[6]);
    const rest = m[6].replace(/\b(cancell?ed|abgesagt)\b/i, '').trim();
    const plus = rest.search(/\s\+/);
    const wo = (plus < 0 ? rest : rest.slice(0, plus)).trim();
    const komma = wo.indexOf(',');
    shows.push({
      von: iso(von), bis: iso(bis), abgesagt,
      stadt: (komma < 0 ? wo : wo.slice(0, komma)).trim(),
      ort: komma < 0 ? '' : wo.slice(komma + 1).trim(),
      mit: plus < 0 ? '' : rest.slice(plus).replace(/^\s*\+\s*/, '').trim(),
    });
  }
  shows.sort((a, b) => a.von.localeCompare(b.von));
  return { shows, gefunden };
}

export function kalender({ jahr, doc, regeln, shows }) {
  const tage = {};
  const drin = (e, d) => e.von <= d && d <= e.bis;
  for (let t = Date.UTC(jahr, 0, 1); t < Date.UTC(jahr + 1, 0, 1); t += DAY) {
    const d = iso(t), gerade = kw(d) % 2 === 0;
    const weg = doc.abwesend.filter((a) => drin(a, d))
      .map(({ name, notiz, vielleicht }) => ({ name, notiz, vielleicht }));
    const eltern = [...new Set([...regeln.map((r) => r.name), ...doc.ausnahmen.map((a) => a.name)])];
    const kinder = eltern.filter((n) => {
      const x = doc.ausnahmen.filter((a) => a.name === n && drin(a, d)).at(-1);
      if (x) return x.da;
      const r = regeln.find((r) => r.name === n);
      return r ? r.gerade === gerade : false;
    });
    const show = shows.findIndex((s) => !s.abgesagt && drin(s, d));
    const status = show >= 0 ? 'show'
      : weg.some((w) => !w.vielleicht) ? 'weg'
      : weg.length ? 'fragen'
      : kinder.length ? 'tausch' : 'frei';
    tage[d] = { status, weg, kinder, ...(show >= 0 && { show }) };
  }
  return tage;
}
