# Blitzblank

Web-App für saubere Schultoiletten: Verschmutzungen und Schließungen melden, Toiletten reinigen (Vorher-/Nachher-Foto), Punkte sammeln, freiwillige Rangliste.

Läuft komplett auf Cloudflare: **Worker** (API + Frontend als Static Assets), **D1** (Datenbank), später **R2** (Fotos). Live unter `blitzblank.eierman.cc`.

## Struktur

```
src/         Worker (API)
web/         Frontend (PWA), wird als Static Assets ausgeliefert
migrations/  D1-Schema und Seed-Daten
wrangler.jsonc
```

## Lokal starten

```powershell
npm install
copy .dev.vars.example .dev.vars   # dann HASH_PEPPER setzen
npm run db:migrate:local
npm run dev                        # http://localhost:8787
```

## Cloudflare einrichten (einmalig)

```powershell
npx wrangler login
npx wrangler d1 create blitzblank  # database_id in wrangler.jsonc eintragen
npm run db:migrate:remote
npx wrangler secret put HASH_PEPPER
npm run deploy
```

Danach das GitHub-Repo im Cloudflare-Dashboard unter Workers → Blitzblank → Settings → Build verbinden, dann deployt jeder Push auf `main` automatisch.

## Branches

`main` ist produktiv. Neue Funktionen entstehen auf `feature/…`-Branches und kommen per Pull Request nach `main`.

## Stand

- [x] Grundgerüst, Schema, Toiletten-Liste, Statusanzeige
- [x] Anmeldung über Nextcloud Login Flow v2 (App-Passwort wird sofort widerrufen, nur HMAC der ID gespeichert)
- [ ] WhatsApp-Verifizierung (Webhook, dann `REQUIRE_WHATSAPP` auf `"true"`)
- [ ] Meldungen mit Foto-Upload (R2)
- [ ] Reinigung, Punkte, Rangliste
