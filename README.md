# Blitzblank

Web-App gegen verschmutzte Schultoiletten. Schülerinnen und Schüler sehen, welche Toiletten offen und in Ordnung sind, melden Probleme mit Foto, machen sauber (Vorher-/Nachher-Foto), tragen Besuche per QR-Code ein und sammeln Punkte für eine freiwillige Rangliste.

Läuft komplett auf Cloudflare unter `blitzblank.eierman.cc`:

| Teil | Technik |
|---|---|
| API | Cloudflare Worker (TypeScript, Zod) |
| Frontend | Preact + Vite, als Static Assets vom selben Worker (eine Origin, kein CORS) |
| Datenbank | D1 `blitzblank-db` (Westeuropa) |
| Fotos | R2 `blitzblank-fotos`, nach 30 Tagen automatisch gelöscht |
| Foto-Prüfung | Claude (optional, `ANTHROPIC_API_KEY`) |
| Anmeldung | WhatsApp-Code (Meta Cloud API) + einmalig Schul-Nextcloud (Login Flow v2) |
| Aufräumen | Cron täglich 03:00 UTC |

## Funktionen

- **Übersicht**: alle Toiletten als Türschild mit Schlossanzeiger (frei, gemeldet, kritisch, zu), nach Gebäudeteil, filterbar nach Jungs/Mädchen.
- **Melden**: verschmutzt, beschmiert, verstopft, überflutet, kaputt (Foto Pflicht), kein Papier, Sonstiges. Duplikate werden erkannt und auf „Bestätigen“ umgeleitet.
- **Bestätigen**: Mitschüler bestätigen fremde Meldungen; zwei Bestätigungen machen eine ungeprüfte Meldung gültig.
- **Schließung/Öffnung melden**, optional mit Foto, mit Schutz gegen Hin-und-her-Schalten.
- **Saubermachen**: Vorher-Foto (sofort hochgeladen, die Zeit läuft mit), Nachher-Foto, erledigte Meldungen auswählen. Punkte je nach sichtbarer Verbesserung.
- **Besuch eintragen** per QR-Code an der Toilette, mit Kurzbewertung (sauber, geht so, dreckig).
- **Rangliste** (7 Tage, 30 Tage, gesamt): nur mit Spitznamen und eigener Zustimmung.
- **Profil**: Punkteverlauf, Spitzname, Abmelden auf allen Geräten, Konto löschen.
- **Admin**: Prüf-Warteschlange mit KI-Urteil, Toiletten verwalten und öffnen/schließen, QR-Codes drucken und erneuern, Nutzer sperren, Admins ernennen, Punkte korrigieren.
- **PWA**: installierbar, Kamera direkt aus der App.

Punkte und Limits stehen zentral in [`src/shared/rules.ts`](src/shared/rules.ts) und werden in der App auf „So funktioniert's“ angezeigt.

## Datenschutz-Entscheidungen

- Nextcloud-ID, Handynummer und IP werden nur als HMAC (mit geheimem `HASH_PEPPER`) gespeichert.
- Das Nextcloud-App-Passwort wird genau einmal für die ID-Abfrage benutzt und sofort widerrufen, auch nach Fehlern. Schlägt der Widerruf fehl, schlägt die Anmeldung fehl.
- Fotos werden im Browser verkleinert (EXIF/GPS fallen dabei weg), sind nur angemeldet sichtbar und werden nach 30 Tagen gelöscht. Fotos mit erkennbaren Personen löscht die Prüfung sofort.
- Sessions liegen nur als SHA-256 des Tokens in der Datenbank. Cookies: `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`; schreibende Anfragen nur von der eigenen Origin.
- Schriften selbst gehostet (kein Google Fonts), strenge Content-Security-Policy.

**Vor dem Start ausfüllen:** Betreiber und Kontakt in [`src/web/content.ts`](src/web/content.ts) (erscheint auf der Datenschutzseite). Am besten mit Schule und Datenschutzbeauftragtem abstimmen.

## Entwicklung

```powershell
npm install
copy .dev.vars.example .dev.vars   # HASH_PEPPER setzen
npm run db:migrate:local
npm run dev                         # baut das Frontend und startet den Worker auf http://localhost:8787
```

Für schnelles Arbeiten an der Oberfläche parallel `npm run dev:web` (Vite mit Proxy auf den Worker).

```powershell
npm run check    # Typen (Worker + Frontend), Tests, Build
```

## Einrichtung bei Cloudflare

```powershell
npx wrangler d1 create blitzblank-db --location weur   # ID in wrangler.jsonc eintragen
npx wrangler r2 bucket create blitzblank-fotos
npm run db:migrate:remote
npx wrangler secret put HASH_PEPPER        # einmal setzen, danach nie ändern
npx wrangler secret put ADMIN_NC_IDS       # Nextcloud-Benutzer-IDs der Admins, kommagetrennt
npm run deploy
```

Optional:

- **Foto-Prüfung mit Claude:** `npx wrangler secret put ANTHROPIC_API_KEY`. Modell über `AI_MODEL` in `wrangler.jsonc`. Ohne Schlüssel prüfen Admins bzw. Mitschüler.
- **WhatsApp (Meta Cloud API, Graph v27.0):**
  1. Auf developers.facebook.com eine App vom Typ „Business“ mit dem Produkt WhatsApp anlegen. Eigene Nummer unter WhatsApp → API Setup hinzufügen (darf noch nicht bei WhatsApp registriert sein, Bestätigung per SMS oder Anruf, Anzeigename nötig).
  2. WhatsApp → Configuration: Callback-URL `https://blitzblank.eierman.cc/api/whatsapp/webhook`, Verify-Token = Wert von `WHATSAPP_VERIFY_TOKEN`, dann das Feld `messages` abonnieren.
  3. App auf **Live** stellen (sonst kommen evtl. keine Webhooks). Datenschutz-URL: `https://blitzblank.eierman.cc/datenschutz`.
  4. Dauerhaften Token erzeugen: business.facebook.com → Einstellungen → Systemnutzer → App und WhatsApp-Konto mit voller Kontrolle zuweisen → Token mit `business_management`, `whatsapp_business_messaging`, `whatsapp_business_management`.
  5. Secrets setzen und `WHATSAPP_NUMBER` in `wrangler.jsonc` eintragen:
     ```powershell
     npx wrangler secret put WHATSAPP_VERIFY_TOKEN
     npx wrangler secret put WHATSAPP_APP_SECRET         # App-Einstellungen → Allgemein → App-Geheimcode
     npx wrangler secret put WHATSAPP_ACCESS_TOKEN       # für die Antwort "Code bestätigt"
     npx wrangler secret put WHATSAPP_PHONE_NUMBER_ID    # WhatsApp → API Setup
     ```
  Solange WhatsApp nicht vollständig eingerichtet ist, läuft die Anmeldung nur über die Schul-Nextcloud. Antworten innerhalb von 24 Stunden nach einer Nachricht des Schülers sind ohne Vorlage erlaubt.

Danach im Dashboard unter Workers → blitzblank → Settings → Build das Repo verbinden (Branch `main`, Build-Befehl `npm run build`), dann deployt jeder Merge automatisch.

## Aufbau

```
src/shared/      Typen und Spielregeln (Worker + Frontend)
src/worker/      API: routes/, services/, auth/, domain/
src/web/         Frontend: pages/, components/, lib/, styles/, public/
migrations/      D1-Schema und Toiletten
test/            Vitest
```

## Branches

`main` ist produktiv. Neue Funktionen entstehen auf `feature/…`-Branches (lokal als eigene Ordner neben `main`) und kommen per Pull Request nach `main`.
