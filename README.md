# Ghost Hunter XR

Ein Geisterjagd-Spiel im Browser – gebaut mit TypeScript, Three.js und WebXR.
Auf Android-Handys erscheinen die Geister per AR im echten Raum, auf allen anderen Geräten
(Laptop, iPhone, Tablet) wird in einem virtuellen Spukhaus gespielt.

Projekt im Kurs *Webapplikationen mit TypeScript* (FHV, WiSe 2026/27) – Sümi, Ayten, Begüm.

## Starten

```bash
npm install
npm run dev         # http://localhost:5173 am Laptop (3D-Modus)
npm run dev:phone   # HTTPS + im WLAN erreichbar → „Network"-Adresse am Handy öffnen
npm run build       # Typprüfung (tsc) + Produktions-Build nach dist/
npm run preview     # gebauten Stand lokal ansehen
```

- **AR** läuft auf **Android + Chrome** (ARCore, WebXR `immersive-ar`). iPhone/Safari unterstützt WebXR-AR nicht → dort läuft der 3D-Modus.
- WebXR braucht einen sicheren Kontext (HTTPS). `localhost` zählt als sicher, am Handy übers WLAN nicht – deshalb `dev:phone` mit selbst signiertem Zertifikat. Die Zertifikatswarnung mit „Trotzdem fortfahren" bestätigen.
- Laptop und Handy müssen im selben WLAN sein. 🎧 Kopfhörer empfohlen (räumlicher Sound).

## Spielen

**Ziel:** Alle Geister fangen, bevor die Zeit abläuft.

| Aktion | 3D-Modus (Desktop) | 3D-Modus (Touch) | AR (Android) |
|---|---|---|---|
| Bewegen | W A S D | Joystick links | selbst herumgehen |
| Umschauen | Maus | Wischen | Handy drehen |
| Fangen (schnell tippen) | Linksklick oder E | Capture-Button | Capture-Button |
| UV-Licht an/aus | F | UV-Button | UV-Button |
| Pause | P | Pause-Button | Pause-Button |

- **UV-Licht:** Ohne Licht sind die Geister kaum zu sehen und nicht fangbar. Der Akku leert sich beim Leuchten und lädt sich im Dunkeln wieder auf. Zu Beginn jeder Runde ist das Licht aus.
- **Fangen:** Geist in die Bildmitte nehmen, näher als 1,2 m herangehen und schnell tippen, bis der Fangbalken voll ist. Solange ein Geist im Visier ist, hält er still.
- **Geistertypen:** normal (+100, bei Befreiung durch den bösen Geist wieder −100) · flink (braucht mehr Taps) · **böse, rote Aura** (nicht fangen – sonst kommen alle gefangenen Geister frei) · **Time-Geist, goldene Aura** (+10 Sekunden).
- **Hilfen:** Radar oben rechts und Pfeil mit Distanz zum nächsten Geist. In den letzten 10 Sekunden kommen weit entfernte Geister zu dir.
- **AR-Start („Ritual"):** In die Mitte des Raums stellen und die Raumgröße eingeben – daraus ergibt sich, wie weit weg die Geister erscheinen.

### Levels

| Level | Zeit | Geister | Verhalten |
|---|---|---|---|
| 1 | 45 s | 6 | stehen still |
| 2 | 45 s | 6 | wandern herum |
| 3 | 40 s | 7 | wandern & flüchten, reißen sich beim Fangen los |
| 4+ | 35 s | 8 | zusätzlich: verschwinden und tauchen woanders auf |

Die Punkte werden über die Levels addiert („Try Again" setzt auf den Stand vor der Runde zurück). Freigeschaltete Levels bleiben gespeichert („Continue" im Startmenü).

## Projektstruktur

| Ordner | Inhalt | Zuständig |
|---|---|---|
| `src/main.ts` | Verbindet alle Bereiche, Render-Loop | gemeinsam |
| `src/types.ts` | Gemeinsame Typen (`Ghost`, `GameSnapshot`, `LevelConfig` …) | gemeinsam |
| `src/core/` | Szene, Kamera, Renderer, Licht | gemeinsam |
| `src/xr/` | AR-Session, Tracking-Verlust, Start-Ritual | Sümi |
| `src/ghosts/` | Geister spawnen, Modelle, Bewegung, UV-Sichtbarkeit | Sümi |
| `src/audio/` | Musik, räumliche Sounds (Web Audio API) | Sümi |
| `src/effects/` | Grusel-Atmosphäre (Vignette, Flackern) | Sümi |
| `src/desktop/` | 3D-Modus: Spukhaus, Kollision, Maus/WASD/Touch, UV-Taschenlampe | Ayten |
| `src/game/` | Zielen, Fangen, Score, Zeit, UV-Akku, Pause, Levels | Ayten |
| `src/ui/` | Screens & HUD (Radar, Pfeil, Timer, Pause-Menü) | Begüm |
| `public/models/`, `public/sounds/` | 3D-Modelle (`.glb`) und Sounds – siehe [CREDITS.md](CREDITS.md) | alle |

Alle HTML-Anzeigen liegen in `<div id="ui">` – nur so bleiben sie in AR sichtbar (WebXR `dom-overlay`).

## Stack
Vite · TypeScript · Three.js · WebXR Device API · Web Audio API
