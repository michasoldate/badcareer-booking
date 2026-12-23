import { readFile, mkdir, cp, writeFile } from 'node:fs/promises';
import { webcrypto as c, createHash, createSign } from 'node:crypto';
import { parseDoc, parseShows, parseKinderRegel, kalender } from './parse.js';

const env = process.env;
const RUNDEN = 600000;

async function hole(url, opt) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...opt });
      if (r.ok) return r;
      throw new Error(`Antwort ${r.status}`);
    } catch (e) {
      if (i === 2) throw e;
      await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)));
    }
  }
}

async function googleToken(key) {
  const b = (x) => Buffer.from(JSON.stringify(x)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const kopf = `${b({ alg: 'RS256', typ: 'JWT' })}.${b({
    iss: key.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly',
    aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 600 })}`;
  const sig = createSign('RSA-SHA256').update(kopf).sign(key.private_key, 'base64url');
  const r = await hole('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${kopf}.${sig}` }),
  });
  return (await r.json()).access_token;
}

async function ladeDoc() {
  if (env.DOC_FILE) return readFile(env.DOC_FILE, 'utf8');
  const id = env.BOOKING_DOC?.match(/[\w-]{30,}/)?.[0];
  if (!id) throw new Error('Secret BOOKING_DOC fehlt oder enthält keinen Google-Docs-Link.');
  try {
    if (env.GOOGLE_SERVICE_ACCOUNT) {
      const token = await googleToken(JSON.parse(env.GOOGLE_SERVICE_ACCOUNT));
      const r = await hole(`https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=text/plain`,
        { headers: { authorization: `Bearer ${token}` } });
      return await r.text();
    }
    const r = await hole(`https://docs.google.com/document/d/${id}/export?format=txt`);
    if (!r.headers.get('content-type')?.startsWith('text/plain')) throw new Error('Google verlangt eine Anmeldung');
    return await r.text();
  } catch (e) {
    throw new Error(`Booking-Doc nicht lesbar (${e.message}). Ist die Freigabe noch aktiv?`);
  }
}

async function ladeShows(url) {
  if (env.SHOWS_FILE) return readFile(env.SHOWS_FILE, 'utf8');
  try { return await (await hole(url)).text(); }
  catch (e) { throw new Error(`Shows-Seite nicht lesbar (${e.message}).`); }
}

async function verschluessele(daten, passwort) {
  const salt = c.getRandomValues(new Uint8Array(16)), iv = c.getRandomValues(new Uint8Array(12));
  const roh = await c.subtle.importKey('raw', new TextEncoder().encode(passwort), 'PBKDF2', false, ['deriveKey']);
  const key = await c.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: RUNDEN },
    roh, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await c.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(daten)));
  const b = (x) => Buffer.from(x).toString('base64');
  return { runden: RUNDEN, salt: b(salt), iv: b(iv), daten: b(ct) };
}

try {
  const { jahr, showsUrl } = JSON.parse(await readFile('config.json', 'utf8'));
  const passwort = env.SITE_PASSWORD?.normalize('NFKC').trim() ?? '';
  if (passwort.length < 12) throw new Error('Secret SITE_PASSWORD fehlt oder ist kürzer als 12 Zeichen.');
  const regeln = parseKinderRegel(env.KINDER_REGEL);
  if (!regeln.length) throw new Error('Secret KINDER_REGEL fehlt.');
  const [docText, html] = await Promise.all([ladeDoc(), ladeShows(showsUrl)]);
  const doc = parseDoc(docText, jahr);
  const { shows, gefunden } = parseShows(html, jahr);
  // Lieber abbrechen und den alten Stand stehen lassen, als einen leeren Kalender zeigen
  if (!doc.abwesend.length) throw new Error('Im Booking-Doc wurden keine Termine gefunden.');
  if (!gefunden) throw new Error('Auf der Shows-Seite wurden keine Termine gefunden.');
  for (const r of regeln) if (!doc.namen.includes(r.name))
    doc.hinweise.push(`Die Kinderwochen gelten für ${r.name}, der Name steht aber nicht im Booking-Doc.`);

  const daten = {
    jahr, stand: new Date().toISOString(), namen: doc.namen, abwesend: doc.abwesend,
    regeln, shows, hinweise: doc.hinweise, tage: kalender({ jahr, doc, regeln, shows }),
  };
  await mkdir('dist', { recursive: true });
  await cp('site', 'dist', { recursive: true });
  // Versionsnummer an Stil und Skript hängen, damit Browser nie alte und neue Dateien mischen
  let seite = await readFile('dist/index.html', 'utf8');
  for (const datei of ['stil.css', 'app.js']) {
    const v = createHash('sha256').update(await readFile(`dist/${datei}`)).digest('hex').slice(0, 10);
    seite = seite.replace(`"${datei}"`, `"${datei}?v=${v}"`);
  }
  await writeFile('dist/index.html', seite);
  await writeFile('dist/daten.json', JSON.stringify(await verschluessele(daten, passwort)));
  // Das Protokoll ist öffentlich: nur Anzahlen, keine Inhalte
  console.log(`Fertig: ${doc.abwesend.length} Abwesenheiten, ${shows.length} Shows, ${doc.hinweise.length} Hinweise.`);
} catch (e) {
  console.error(`::error::${e.message}`);
  process.exit(1);
}
