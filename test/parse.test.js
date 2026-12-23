import test from 'node:test';
import assert from 'node:assert/strict';
import { daten, parseDoc, parseShows, parseKinderRegel, kalender, kw } from '../src/parse.js';

const eins = (s) => { const r = daten(s, 2027); assert.equal(r.fehler, false, s); assert.equal(r.bereiche.length, 1, s); return `${r.bereiche[0].von} ${r.bereiche[0].bis}`; };

test('Schreibweisen von Terminen', () => {
  for (const [s, soll] of [
    ['14.5.-18.5.', '2027-05-14 2027-05-18'], ['26.02 - 28.2.2027 (Ort)', '2027-02-26 2027-02-28'],
    ['03.02 - 14.02. (Ort)', '2027-02-03 2027-02-14'], ['12.10.', '2027-10-12 2027-10-12'],
    ['15-17.01.', '2027-01-15 2027-01-17'], ['10.-12.09', '2027-09-10 2027-09-12'],
    ['18.06. - 20.6.27', '2027-06-18 2027-06-20'], ['1.3. bis 4.3.', '2027-03-01 2027-03-04'],
    ['28.12.-03.01.', '2027-12-28 2028-01-03'], ['28.12.-03.01.2027', '2026-12-28 2027-01-03'],
  ]) assert.equal(eins(s), soll, s);
  assert.equal(daten('1.3., 5.3. und 9.3.', 2027).bereiche.length, 3);
  assert.equal(daten('31.02.', 2027).fehler, true);
  assert.equal(daten('20.05.-10.05.', 2027).fehler, true);
});

test('Doc: Personen, Notizen, Ausnahmen, Unklares', () => {
  const d = parseDoc('\uFEFFBooking Nicht Verfügbar\r\n\r\nAnna\r\n1.3.-4.3. in Rom\r\n5.4. (kann ggf. auch gehen)\r\nKinder 8.3.-9.3.\r\nKinderfrei: 20.3.\r\nKW 12 weg\r\nBen\r\n', 2027);
  assert.deepEqual(d.namen, ['Anna', 'Ben']);
  assert.equal(d.abwesend.length, 2);
  assert.equal(d.abwesend[0].notiz, 'in Rom');
  assert.equal(d.abwesend[1].vielleicht, true);
  assert.deepEqual(d.ausnahmen.map((a) => a.da), [true, false]);
  assert.equal(d.hinweise.length, 2);
});

test('Shows', () => {
  const { shows, gefunden } = parseShows('<p><span>UPCOMING<br></span><span>19.02.2027 </span><b>Stadt</b>, Club + A, B&#39;s<br>1.3.2027 Dorf, Halle + C CANCELLED</p><p>12.12.2026 X, Y</p>', 2027);
  assert.equal(gefunden, 3);
  assert.deepEqual(shows[0], { von: '2027-02-19', bis: '2027-02-19', abgesagt: false, stadt: 'Stadt', ort: 'Club', mit: "A, B's" });
  assert.equal(shows[1].abgesagt, true);
});

test('Kinderwochen und Status', () => {
  assert.equal(kw('2027-01-03'), 53); assert.equal(kw('2027-01-04'), 1); assert.equal(kw('2027-12-31'), 52);
  const doc = parseDoc('Anna\n14.1.\nKinderfrei 15.1.\nKinder 4.1.', 2027);
  const t = kalender({ jahr: 2027, doc, regeln: parseKinderRegel('Anna: gerade'), shows: [] });
  assert.equal(Object.keys(t).length, 365);
  assert.equal(t['2027-01-14'].status, 'weg');
  assert.equal(t['2027-01-15'].status, 'frei');
  assert.equal(t['2027-01-16'].status, 'tausch');
  assert.equal(t['2027-01-04'].status, 'tausch');
  assert.equal(t['2027-01-05'].status, 'frei');
});
