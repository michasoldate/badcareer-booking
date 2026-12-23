# Bandkalender

Baut täglich gegen 5:23 Uhr (Sommerzeit 6:23 Uhr) aus dem Booking-Doc und der Shows-Seite einen Jahreskalender und veröffentlicht ihn über GitHub Pages. Die Daten liegen dort nur verschlüsselt, lesbar mit dem Bandpasswort.

Dieses Repo ist öffentlich. Passwort, Doc-Link und Kinderwochen gehören deshalb nur in die Secrets.

## Einrichtung

1. **Settings > Pages > Source**: „GitHub Actions“ wählen.
2. **Settings > Secrets and variables > Actions > New repository secret**:

   | Name | Inhalt |
   |---|---|
   | `SITE_PASSWORD` | Bandpasswort, mindestens 12 Zeichen, am besten vier zufällige Wörter |
   | `BOOKING_DOC` | Link zum Google-Doc |
   | `KINDER_REGEL` | Wochen, in denen die Kinder da sind, z. B. `Anna, Ben: gerade` |

3. Zugriff auf das Doc, eine der beiden Varianten:
   - Doc freigeben: „Jeder mit dem Link: Betrachter“.
   - Doc privat lassen: In Google Cloud ein Dienstkonto anlegen, die Drive API aktivieren, das Doc für die E-Mail-Adresse des Dienstkontos freigeben und dessen JSON-Schlüssel als Secret `GOOGLE_SERVICE_ACCOUNT` speichern.
4. **Actions > Kalender aktualisieren > Run workflow** starten. So lässt sich der Kalender auch später jederzeit sofort aktualisieren.

## Schreibweise im Doc

Name in eine eigene Zeile, darunter ein Termin pro Zeile. Ort oder Notiz dahinter.

    Anna
    14.5.-18.5. in Rom
    12.10.
    6.5.-9.5. (kann ggf. auch gehen)
    Kinder 10.5.-12.5.
    Kinderfrei 22.3.-28.3.

- „ggf.“, „evtl.“ oder „vielleicht“ markiert den Termin als vielleicht möglich.
- „Kinder“ und „Kinderfrei“ sind Ausnahmen vom Wochenrhythmus, etwa in den Ferien.
- Was sich nicht lesen lässt, steht unten auf der Kalenderseite unter „Im Booking-Doc prüfen“.

## Wenn etwas klemmt

Schlägt ein Lauf fehl, bleibt der letzte Stand online. Der Grund steht unter **Actions**. Ab drei Tagen ohne Aktualisierung zeigt die Seite einen Warnhinweis.

Für ein neues Jahr `jahr` in `config.json` ändern und im Secret `BOOKING_DOC` das neue Doc eintragen.
