const $ = (id) => document.getElementById(id);
const SPEICHER = 'bad-career-kalender';
const merke = {
  lies() { try { return localStorage.getItem(SPEICHER); } catch { return null; } },
  setze(v) { try { v ? localStorage.setItem(SPEICHER, v) : localStorage.removeItem(SPEICHER); } catch {} },
};

// Kleiner Baukasten: Text wird immer als Text eingesetzt, nie als HTML
function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'f') e.style.setProperty('--f', v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter((x) => x != null && x !== false));
  return e;
}

// Mikrofon für Showtage
const mikro = () => {
  const t = document.createElement('template');
  t.innerHTML = '<svg class="mikro" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="1.5" width="8" height="13" rx="4" fill="currentColor"/><path d="M4.5 10.5v1a7.5 7.5 0 0 0 15 0v-1M12 19v3.5M7.5 22.5h9" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  return t.content.firstChild;
};

const datum = (d) => new Date(d + 'T12:00:00Z');
const fmt = (o) => new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', ...o });
const kurz = fmt({ day: '2-digit', month: '2-digit' }), lang = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const tagKurz = fmt({ weekday: 'short' }), monatF = fmt({ month: 'long' });
const heute = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
const spanne = (a) => (a.von === a.bis ? kurz.format(datum(a.von)) : `${kurz.format(datum(a.von))} bis ${kurz.format(datum(a.bis))}`);
const und = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} und ${l.at(-1)}`);
const plus = (d, n) => { const t = datum(d); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
function kw(d) {
  const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}

async function entschluessele(pw) {
  const p = await (await fetch('daten.json', { cache: 'no-cache' })).json();
  const b = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const roh = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b(p.salt), iterations: p.runden },
    roh, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  try {
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(p.iv) }, key, b(p.daten))));
  } catch { return null; }
}

function zeige(D) {
  $('tor').hidden = true;
  const farbe = (n) => `var(--p${Math.max(0, D.namen.indexOf(n)) % 6})`;
  const kuerzel = (n) => (D.namen.filter((x) => x[0] === n[0]).length > 1 ? n.slice(0, 2) : n[0]);
  const an = new Set(D.namen);
  let kinderAn = true, gewaehlt = null;

  const wegAn = (d) => D.tage[d].weg.filter((w) => an.has(w.name));
  function urteil(d) {
    const t = D.tage[d], fest = t.weg.filter((w) => !w.vielleicht), evtl = t.weg.filter((w) => w.vielleicht);
    const s = [];
    if (t.show != null) { const x = D.shows[t.show]; s.push(`Gebucht: ${[x.stadt, x.ort].filter(Boolean).join(', ')}${x.mit ? ' mit ' + x.mit : ''}.`); }
    const mitGrund = (w) => w.name + (w.notiz ? ` (${w.notiz})` : '');
    if (fest.length) s.push(`Nicht verfügbar: ${und(fest.map(mitGrund))}.`);
    if (evtl.length) s.push(`Eingetragen, vielleicht trotzdem möglich: ${und(evtl.map(mitGrund))}.`);
    if (t.kinder.length) s.push(`Nicht kinderfrei: ${und(t.kinder)}. Für einen Gig muss getauscht werden.`);
    if (!s.length) s.push('Alle verfügbar, alle kinderfrei.');
    else if (!t.weg.length && !t.kinder.length) s.push('Alle verfügbar, alle kinderfrei.');
    return s;
  }

  const std = new Date(D.stand), alter = Math.floor((Date.now() - std) / 864e5);
  const standText = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', dateStyle: 'medium', timeStyle: 'short' }).format(std);
  const kopf = el('header', { class: 'kopf' }, el('h1', {}, `Bad Career ${D.jahr}`),
    el('p', { class: alter >= 3 ? 'stand alt' : 'stand' }, alter >= 3 ? `Seit ${alter} Tagen nicht aktualisiert, Stand ${standText}` : `Stand ${standText} Uhr`));

  const shows = el('section', {}, el('h2', {}, 'Gebuchte Shows'),
    D.shows.length ? el('ul', { class: 'shows' }, D.shows.map((s) => {
      const t = D.tage[s.von], weg = t.weg.map((w) => w.name);
      return el('li', { class: s.bis < heute ? 'vorbei' : null },
        el('time', { datetime: s.von }, `${tagKurz.format(datum(s.von))} ${s.von === s.bis ? kurz.format(datum(s.von)) : spanne(s)}`),
        el('div', {}, el('span', { class: s.abgesagt ? 'ab' : null }, el('strong', {}, s.stadt), s.ort && `, ${s.ort}`, s.mit && ` + ${s.mit}`),
          s.abgesagt && ' abgesagt',
          !s.abgesagt && weg.length > 0 && el('span', { class: 'achtung voll' }, `${und(weg)} nicht verfügbar`),
          !s.abgesagt && t.kinder.length > 0 && el('span', { class: 'achtung' }, `${und(t.kinder)} nicht kinderfrei, Tausch nötig`)));
    })) : el('p', {}, `Für ${D.jahr} steht noch keine Show auf der Bandseite.`));

  const aus = el('output', { for: 'frage' });
  const pruefe = (d) => aus.replaceChildren(...(D.tage[d] ? [el('strong', {}, `${lang.format(datum(d))}, KW ${kw(d)}`), ...urteil(d).map((x) => el('div', {}, x))] : []));
  // Vorbelegt, weil die Datumsauswahl sonst im heutigen Monat aufgeht, auch wenn der vor dem Kalenderjahr liegt
  const start = heute < `${D.jahr}-01-01` ? `${D.jahr}-01-01` : D.tage[heute] ? heute : '';
  const pruefen = el('section', { class: 'pruefen' }, el('h2', {}, 'Anfrage prüfen'),
    el('label', { for: 'frage' }, 'Datum der Anfrage'),
    el('input', { id: 'frage', type: 'date', value: start, min: start || `${D.jahr}-01-01`, max: `${D.jahr}-12-31`, oninput: (e) => pruefe(e.target.value) }), aus);
  pruefe(start);

  const leiste = el('div', { class: 'leiste', role: 'group', 'aria-label': 'Anzeige filtern' },
    D.namen.map((n) => el('button', { type: 'button', f: farbe(n), 'aria-pressed': 'true', onclick: (e) => {
      an.has(n) ? an.delete(n) : an.add(n); e.currentTarget.setAttribute('aria-pressed', an.has(n)); male();
    } }, n)),
    el('button', { type: 'button', 'aria-pressed': 'true', onclick: (e) => { kinderAn = !kinderAn; e.currentTarget.setAttribute('aria-pressed', kinderAn); male(); } }, 'Kinderwochen'),
    heute.startsWith(String(D.jahr)) && el('button', { type: 'button', class: 'heute', onclick: () => $('m' + (+heute.slice(5, 7) - 1)).scrollIntoView() }, 'Heute'));

  const eltern = und([...new Set(Object.values(D.tage).flatMap((t) => t.kinder))]);
  const legende = el('ul', { class: 'legende' },
    el('li', {}, el('i', { class: 'frei' }), 'frei, alle können'),
    el('li', {}, el('i', { class: 'weg' }), 'jemand kann nicht'),
    el('li', {}, el('i', { class: 'fragen' }), 'vielleicht möglich, nachfragen'),
    el('li', {}, el('i', { class: 'tausch' }), `geht mit Tausch, ${eltern} nicht kinderfrei`),
    el('li', {}, el('i', { class: 'show' }, mikro()), 'Show gebucht'));

  const knoepfe = {};
  const jahr = el('div', { class: 'jahr' });
  for (let m = 0; m < 12; m++) {
    const g = el('div', { class: 'gitter' }, el('span', {}, 'KW'), ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((x) => el('span', {}, x)));
    let d = `${D.jahr}-${String(m + 1).padStart(2, '0')}-01`;
    const vor = (datum(d).getUTCDay() + 6) % 7;
    g.append(el('span', { class: 'kw' }, String(kw(d))));
    for (let i = 0; i < vor; i++) g.append(el('span'));
    for (; +d.slice(5, 7) === m + 1 && d.startsWith(String(D.jahr)); d = plus(d, 1)) {
      const wt = datum(d).getUTCDay(), tag = d;
      if (wt === 1 && +d.slice(8) > 1) g.append(el('span', { class: 'kw' }, String(kw(d))));
      g.append(knoepfe[d] = el('button', { type: 'button', onclick: () => waehle(gewaehlt === tag ? null : tag) }));
    }
    jahr.append(el('section', { class: 'monat', id: 'm' + m }, el('h3', {}, monatF.format(datum(`${D.jahr}-${String(m + 1).padStart(2, '0')}-01`))), g));
  }

  // Vergangene Monate sind zunächst eingeklappt
  const vorbei = heute.startsWith(String(D.jahr)) ? [...jahr.children].slice(0, +heute.slice(5, 7) - 1) : [];
  for (const m of vorbei) m.hidden = true;
  const frueher = vorbei.length > 0 && el('button', { type: 'button', class: 'frueher', 'aria-expanded': 'false', onclick: (e) => {
    const auf = vorbei[0].hidden;
    for (const m of vorbei) m.hidden = !auf;
    e.currentTarget.setAttribute('aria-expanded', auf);
    e.currentTarget.textContent = auf ? 'Vergangene Monate ausblenden' : 'Vergangene Monate anzeigen';
  } }, 'Vergangene Monate anzeigen');

  function male() {
    for (const [d, k] of Object.entries(knoepfe)) {
      const t = D.tage[d], w = wegAn(d), wt = datum(d).getUTCDay();
      k.className = ['tag', t.show != null ? 'show' : w.some((x) => !x.vielleicht) ? 'weg' : w.length ? 'fragen' : kinderAn && t.kinder.length ? 'tausch' : 'frei',
        kinderAn && t.kinder.length && 'kind',
        (wt === 0 || wt >= 5) && 'we', d < heute && 'vorbei', d === heute && 'heute'].filter(Boolean).join(' ');
      k.setAttribute('aria-label', `${lang.format(datum(d))}. ${urteil(d).join(' ')}`);
      k.setAttribute('aria-pressed', d === gewaehlt);
      k.replaceChildren(el('b', {}, String(+d.slice(8))), ...(t.show != null ? [mikro()] : []),
        el('span', { class: 'wer' }, w.map((x) => el('i', { f: farbe(x.name), class: x.vielleicht ? 'evtl' : null }, kuerzel(x.name)))));
    }
  }
  const detail = el('aside', { id: 'detail', 'aria-live': 'polite', hidden: true });
  function waehle(d) {
    if (gewaehlt) knoepfe[gewaehlt].setAttribute('aria-pressed', 'false');
    const alt = gewaehlt;
    gewaehlt = d; detail.hidden = !d;
    if (!d) { knoepfe[alt]?.focus({ preventScroll: true }); return; }
    knoepfe[d].setAttribute('aria-pressed', 'true');
    detail.replaceChildren(el('div', {}, el('h3', {}, `${lang.format(datum(d))}, KW ${kw(d)}`), urteil(d).map((x) => el('p', {}, x)),
      el('button', { type: 'button', 'aria-label': 'Schließen', onclick: () => waehle(null) }, '×')));
  }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && gewaehlt) waehle(null); });

  const personen = el('div', { class: 'personen' }, D.namen.map((n) => {
    const regel = D.regeln.find((r) => r.name === n);
    return el('section', { f: farbe(n) }, el('h2', {}, n), el('ul', {},
      D.abwesend.filter((a) => a.name === n).map((a) => el('li', {}, spanne(a), a.notiz && el('small', {}, a.notiz))),
      regel && el('li', {}, `Kinderfrei in ${regel.gerade ? 'ungeraden' : 'geraden'} KW`)));
  }));

  $('app').replaceChildren(kopf, el('div', { class: 'oben' }, shows, pruefen), leiste, legende, frueher || '', jahr, personen,
    D.hinweise.length ? el('section', { class: 'hinweise' }, el('h2', {}, 'Im Booking-Doc prüfen'), el('ul', {}, D.hinweise.map((h) => el('li', {}, h)))) : '',
    el('p', { class: 'fuss' }, 'Vor jeder Zusage trotzdem nachfragen, Termine können sich ändern. Änderungen im Booking-Doc und auf der Shows-Seite erscheinen hier am nächsten Morgen. ',
      el('button', { type: 'button', onclick: () => { merke.setze(null); location.reload(); } }, 'Passwort vergessen lassen')), detail);
  male();
  $('app').hidden = false;
}

async function oeffne(pw, still) {
  try {
    const D = await entschluessele(pw);
    if (D) { zeige(D); return true; }
    if (still) merke.setze(null);
    $('fehler').textContent = still ? 'Das Passwort wurde geändert. Bitte neu eingeben.' : 'Das Passwort stimmt nicht.';
  } catch (e) {
    console.error(e);
    $('fehler').textContent = 'Der Kalender konnte nicht geladen werden. Bitte die Seite neu laden.';
  }
  return false;
}

$('sichtbar').addEventListener('change', (e) => { $('pw').type = e.target.checked ? 'text' : 'password'; });
$('tor').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('fehler').textContent = 'Wird geöffnet …';
  const pw = $('pw').value.normalize('NFKC').trim();
  if (await oeffne(pw)) merke.setze($('merken').checked ? pw : null);
});
const alt = merke.lies();
if (!alt || !(await oeffne(alt, true))) $('tor').hidden = false;
