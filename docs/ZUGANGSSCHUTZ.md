# Zugangsschutz mit Microsoft-365-Schulkonto

Ziel: Das Wiki ist nur für Mitglieder der Schule mit Microsoft-365-Konto (Microsoft Entra ID) erreichbar.

## Grundsatz: Schutz nur serverseitig

Ein Passwort- oder Login-Check in JavaScript im Browser ist **kein** Schutz. Die Dateien
(`/content/wiki.json`, `/content/artikel/*.md`, Bilder) liegen trotzdem frei abrufbar auf dem Server
und können direkt per Adresse geöffnet werden. Deshalb enthält dieses Projekt bewusst keinen solchen Schutz.

Der Schutz muss **vor** der Auslieferung jeder Datei greifen – also auf dem Server bzw. am Netlify-Rand („Edge“).

## Aktuell eingerichtet: gemeinsames Wiki-Passwort (verschlüsselt)

Auf GitHub Pages ist das Wiki mit **einem gemeinsamen Passwort** geschützt, und zwar durch **Verschlüsselung**,
nicht durch eine einfache Passwortabfrage:

- Beim Veröffentlichen (`scripts/build-pages.mjs`) werden alle Dateien aus `content/` (Navigation, Artikel, Bilder)
  mit AES-256-GCM verschlüsselt. Der Schlüssel wird mit PBKDF2-SHA256 (600.000 Durchläufe) aus dem Passwort
  abgeleitet. Auch die Dateinamen sind verschleiert. Der Klartext wird **nicht** veröffentlicht.
- Im Browser entschlüsselt `public/assets/js/content-crypto.js` die Inhalte erst nach Eingabe des Passworts.
- Das Passwort kommt aus dem GitHub-Secret `WIKI_PASSWORD` (empfohlen) oder, falls keines angelegt ist,
  aus der Datei `config/wiki-passwort.txt` im (privaten!) Repository. Diese Datei wird nicht veröffentlicht.
  Ein Secret hat immer Vorrang. Mit Secret kann die Datei gelöscht werden.
- Fehlt das Secret oder hat es weniger als 12 Zeichen, bricht die Veröffentlichung ab.

**Passwort ändern:** einfach `config/wiki-passwort.txt` bearbeiten (auf GitHub: Datei öffnen → Stift) –
oder sicherer: *Settings → Secrets and variables → Actions* → `WIKI_PASSWORD` anlegen bzw. *Update*. Danach unter *Actions* → „Wiki veröffentlichen“ → *Run workflow*.
Nach einer Änderung sind alle Geräte automatisch abgemeldet.

**Grenzen:** Alle nutzen dasselbe Passwort. Gibt es jemand weiter, hilft nur ein Passwortwechsel.
Ein schwaches Passwort könnte mit viel Rechenaufwand erraten werden, deshalb lang und ungewöhnlich wählen.
Für besonders schützenswerte Daten (Schüler-, Gesundheits-, Personaldaten) ist das **nicht** ausreichend.
Für persönliche Logins siehe unten (Microsoft 365 / E-Mail-Code).

Das **GitHub-Repository muss privat bleiben**, denn dort liegen die Inhalte im Klartext.

## Unabhängig vom Passwort gilt


- Keine Namen, Telefonnummern, Zugangsdaten, Schüler- oder Gesundheitsdaten.
- **GitHub-Repository privat stellen**, sobald echte Inhalte hinzukommen. Ein öffentliches Repo würde
  alle Artikel offenlegen – egal wie gut die Webseite geschützt ist. Netlify funktioniert auch mit privaten Repos.
- Vor dem Einpflegen echter Inhalte Schulleitung bzw. Datenschutzbeauftragte einbinden (DSGVO).

## Vorbereitete Architektur

```
Browser ──► Netlify Edge Function „auth“ (läuft für /*) ──► statische Dateien aus public/
               │
               ├─ gültiges Sitzungs-Cookie?  → ja: Datei ausliefern
               └─ nein → Weiterleitung zu Microsoft-Login (Entra ID, nur Schul-Tenant)
                          → /auth/callback: Code gegen Token tauschen, Token prüfen,
                            Sitzungs-Cookie setzen → zurück zur ursprünglichen Seite
```

Was im Projekt schon vorbereitet ist:

| Stelle | Vorbereitung |
|---|---|
| `netlify.toml` | Auskommentierter Block `[[edge_functions]] path = "/*"` – schützt **alle** Pfade inkl. `/content/` |
| `public/assets/js/config.js` | `auth.enabled`, `sessionEndpoint` (`/auth/me`), `logoutUrl` (`/auth/logout`) |
| `public/assets/js/app.js` → `setupUser()` | Zeigt Name + „Abmelden“ in der Kopfzeile, wenn `auth.enabled = true`. **Nur Anzeige.** |
| `public/` als einziger veröffentlichter Ordner | Alles, was geschützt werden muss, liegt an einer Stelle |

## Empfohlener Weg: Edge Function + Microsoft Entra ID (OpenID Connect)

1. **App-Registrierung in Entra ID** (durch die Schul-IT / M365-Admin):
   - Kontotyp: *Nur Konten in diesem Organisationsverzeichnis* (Single-Tenant) → nur Schulkonten
   - Redirect-URI: `https://<eure-domain>/auth/callback`
   - Client-Secret erzeugen
   - Optional: Zugriff auf bestimmte Gruppen beschränken („Zuweisung erforderlich“ in der Unternehmens-App)
2. **Umgebungsvariablen in Netlify** (*Project configuration → Environment variables*), niemals im Code:
   `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, `SESSION_SECRET` (lange Zufallszeichenkette)
3. **Edge Function** `netlify/edge-functions/auth.js`:
   - Pfade `/auth/login`, `/auth/callback`, `/auth/logout`, `/auth/me` selbst bearbeiten
   - Login mit Authorization-Code-Flow + PKCE, `state` und `nonce`
   - ID-Token prüfen: Signatur (JWKS von Microsoft), `iss` = euer Tenant, `aud` = Client-ID, `exp`, `nonce`, `tid`
   - Sitzungs-Cookie: signiert/verschlüsselt, `HttpOnly`, `Secure`, `SameSite=Lax`, begrenzte Laufzeit
   - Für Token-Prüfung eine bewährte Bibliothek verwenden (z. B. `jose`), nicht selbst programmieren
4. Block in `netlify.toml` aktivieren, `auth.enabled = true` in `config.js` setzen.
5. Testen: privates Fenster → jede Adresse (auch `/content/wiki.json` direkt) muss zum Login führen.
   Deploy-Previews und Branch-Deploys sind durch die Edge Function ebenfalls geschützt.

## Alternativen

- **Netlify-eigene Funktionen** (Netlify Identity, Passwortschutz/SSO für Projekte): Umfang und Verfügbarkeit
  hängen vom Netlify-Tarif ab und haben sich zuletzt mehrfach geändert. Vorher in der aktuellen Netlify-Dokumentation
  prüfen, ob ein Login mit Microsoft-Schulkonto im gewünschten Tarif möglich ist.
- **Azure Static Web Apps** statt Netlify: hat eine eingebaute Microsoft-Anmeldung. Die Beschränkung auf den eigenen
  Schul-Tenant erfordert dort eine eigene App-Registrierung; je nach Tarif ggf. kostenpflichtig. Das Wiki selbst
  läuft dort unverändert (nur die Weiterleitungen aus `netlify.toml` müssen in `staticwebapp.config.json` übertragen werden).
- **Vorgeschalteter Zugangsdienst** (z. B. Cloudflare Access mit Entra ID als Anbieter).

Egal welcher Weg: Erst wenn ein Aufruf von `/content/wiki.json` im privaten Browserfenster zum Login führt,
ist das Wiki wirklich geschützt.
