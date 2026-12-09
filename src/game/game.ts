// ─────────────────────────────────────────────
// BEREICH: Gameplay (Zielen, Fangen, Score) → Ayten
// ─────────────────────────────────────────────

import * as THREE from 'three';
import type { Ghost, GhostType, GameSnapshot, RoundStatus } from '../types';
import { getLevelConfig } from './levels';

export class Game {
  private ghosts: Ghost[] = [];
  /** Gesamtpunkte über alle Levels eines Durchgangs (Start Hunt / Continue → wieder 0) */
  private score = 0;
  /** Punkte zu Beginn der aktuellen Runde – bei „Try Again" wird darauf zurückgesetzt */
  private roundStartScore = 0;
  private time = 0;
  private status: RoundStatus = 'playing';
  private camera: THREE.Camera;

  // Rundentimer
  /** Länge einer Runde in Sekunden */
  private roundTime = 45;
  /** Bonus-Zeit beim Time-Geist (Sekunden) */
  private timeBonus = 10;
  private remaining = 0;
  /** Erst nach „Start Hunt" läuft die Zeit (vorher ist man im Menü) */
  private started = false;
  /** Aktuelles Level der Runde */
  private level = 1;
  /** localStorage-Schlüssel für das höchste freigeschaltete Level */
  private static readonly HIGHEST_LEVEL_KEY = 'ghost-hunter-highest-level';
  /** Gibt an, ob die Runde pausiert ist. */
  private paused = false;
  // UV-Licht und Akku
  private uvOn = false;
  private battery = 100;

  /** Akkuverbrauch pro Sekunde */
  private readonly batteryDrain = 10;

  /** Akkuaufladung pro Sekunde */
  private readonly batteryRecharge = 5;

  /** Wird aufgerufen, wenn der böse Geist gefangen wurde (freed = wie viele Geister dadurch frei kamen). */
  onEvilCaught?: (freed: number) => void;
  /** Wird aufgerufen, wenn der Time-Geist gefangen wurde. */
  onTimeGhostCaught?: () => void;

  // Zielen
  private raycaster = new THREE.Raycaster();
  private targetedGhost: Ghost | null = null;

  /** Maximale Entfernung zum Geist, aus der man fangen kann (Meter) → man muss näher ran */
  private captureRange = 1.2;
  /** Geist im Visier, aber zu weit weg (für das Fadenkreuz: „Get closer") */
  private tooFarGhost: Ghost | null = null;

  // Fangmechanik
  private captureProgress = 0;
  private capturePerClick = 20;
  private captureDecay = 10;

  constructor(camera: THREE.Camera) {
    this.camera = camera;
  }

  /** Pausiert die laufende Runde. */
  pause(): void {
    if (!this.started || this.status !== 'playing') return;
    this.paused = true;
  }

  /** Setzt eine pausierte Runde fort. */
  resume(): void {
    if (!this.started || this.status !== 'playing') return;
    this.paused = false;
  }

  /** UV-Licht ein- oder ausschalten. */
  setUvOn(on: boolean): void {
    if (!this.started || this.status !== 'playing' || this.paused) return;

    // Leeren Akku nicht einschalten
    if (on && this.battery <= 0) return;

    this.uvOn = on;
  }

  /** UV-Licht umschalten (für den HUD-Button). */
  toggleUv(): void {
    this.setUvOn(!this.uvOn);
  }

  /** Neue Runde starten. */
  start(ghosts: Ghost[], level = this.level): void {
    this.level = level;

    const config = getLevelConfig(this.level);
    this.roundTime = config.roundTime;

    this.ghosts = ghosts;
    // Nach einem Sieg (Next Level) bleiben die Punkte, sonst (Try Again) zurück auf den Rundenbeginn
    if (this.status === 'won') this.roundStartScore = this.score;
    else this.score = this.roundStartScore;
    this.time = 0;
    this.remaining = this.roundTime;
    this.started = true;
    this.status = 'playing';
    this.paused = false;
    this.uvOn = false; // Licht startet aus → Spieler schaltet es bewusst ein (spart Akku)
    this.battery = 100;
    this.targetedGhost = null;
    this.captureProgress = 0;
  }

  /** Wird jeden Frame aufgerufen. */
  update(dt: number): void {
    if (!this.started || this.status !== 'playing' || this.paused) return;

    // UV-Akku aktualisieren
    if (this.uvOn) {
      this.battery = Math.max(
        0,
        this.battery - this.batteryDrain * dt
      );

      // Akku leer → Licht geht aus
      if (this.battery <= 0) {
        this.uvOn = false;
      }
    } else {
      this.battery = Math.min(
        100,
        this.battery + this.batteryRecharge * dt
      );
    }

    this.time += dt;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining <= 0) {
      this.status = 'lost'; // Zeit abgelaufen → die Geister haben dich
      return;
    }

    // Strahl aus der Bildschirmmitte
    this.raycaster.setFromCamera(
      new THREE.Vector2(0, 0),
      this.camera
    );

    // Nur sichtbare Geister (noch nicht erschienene sind unsichtbar, siehe ghostSpawner)
    const availableGhosts = this.ghosts.filter(
      (ghost) => !ghost.caught && ghost.object.visible
    );

    const intersections = this.raycaster.intersectObjects(
      availableGhosts.map((ghost) => ghost.object),
      true
    );

    const previousTarget = this.targetedGhost;
    this.targetedGhost = null;
    this.tooFarGhost = null;

    if (intersections.length > 0) {
      const hitObject = intersections[0].object;

      this.targetedGhost = availableGhosts.find((ghost) => {
        let object: THREE.Object3D | null = hitObject;

        while (object) {
          if (object === ghost.object) return true;
          object = object.parent;
        }

        return false;
      }) ?? null;

      // Zu weit weg → noch nicht fangbar
      if (this.targetedGhost && intersections[0].distance > this.captureRange) {
        this.tooFarGhost = this.targetedGhost;
        this.targetedGhost = null;
      }
    }

    // Bei Zielwechsel Fortschritt zurücksetzen
    if (previousTarget !== this.targetedGhost) {
      this.captureProgress = 0;
    }

    // Schnelle Geister verlieren Fortschritt schneller
    const decay = this.targetedGhost?.type === 'fast'
      ? this.captureDecay * 2
      : this.captureDecay;

    this.captureProgress = Math.max(
      0,
      this.captureProgress - decay * dt
    );
  }

  /** Fangversuch durch Klick oder E. */
  capture(): void {
    if (
      !this.started ||
      this.status !== 'playing' ||
      this.paused ||
      !this.uvOn
    ) return;

    const ghost = this.targetedGhost;

    if (!ghost || ghost.caught) return;

    // Flinke Geister benötigen mehr Klicks
    const progressPerClick = ghost.type === 'fast'
      ? 10
      : this.capturePerClick;

    this.captureProgress = Math.min(
      100,
      this.captureProgress + progressPerClick
    );

    // Geist noch nicht vollständig gefangen
    if (this.captureProgress < 100) return;

    ghost.caught = true;
    ghost.object.visible = false;

    this.captureProgress = 0;
    this.targetedGhost = null;

    if (ghost.type === 'evil') {
      // Alle gefangenen Geister wieder freilassen
      let freed = 0;
      for (const other of this.ghosts) {
        if (other !== ghost && other.caught) {
          other.caught = false;
          other.object.visible = true;
          freed++;
        }
      }

      // Punkte der freigelassenen Geister wieder abziehen (sonst könnte man sie doppelt fangen)
      this.score = Math.max(this.roundStartScore, this.score - freed * 100);

      // Böser Geist bleibt im Spiel
      ghost.caught = false;
      ghost.object.visible = true;
      this.onEvilCaught?.(freed);

    } else {
      this.score += 100;
      if (ghost.type === 'timeadd') {
        this.remaining += this.timeBonus;
        this.onTimeGhostCaught?.();
      }
    }

    // Alle erforderlichen Geister gefangen?
    if (this.huntable.every((g) => g.caught)) {
      this.status = 'won';
    }
  }

  /** Für Fadenkreuz & Fangbalken (ui/): worauf gerade gezielt wird und wie weit der Fang ist (0–100). */
  get aim(): { type: GhostType | null; progress: number; tooFar: boolean } {
    return {
      type: this.targetedGhost?.type ?? this.tooFarGhost?.type ?? null,
      progress: this.captureProgress,
      tooFar: this.tooFarGhost !== null,
    };
  }

  /** Geist, der gerade anvisiert (und gefangen) wird – nur lesen. Für „Geist wehrt sich" in ghosts/. */
  get targetGhost(): Ghost | null {
    return this.targetedGhost;
  }

  /** Verbleibende Zeit der Runde in Sekunden (für den Timer in ui/). */
  get timeLeft(): number {
    return this.remaining;
  }
  

  /** Aktuelles Level auslesen. */
  get currentLevel(): number {
    return this.level;
  }

  /** Level für die nächste Runde setzen (z. B. „Start Hunt" = 1, „Continue" = höchstes Level). */
  setLevel(level: number): void {
    this.level = Math.max(1, Math.floor(level));
    // Neuer Durchgang → Gesamtpunkte von vorne
    this.score = 0;
    this.roundStartScore = 0;
  }

  /** Höchstes freigeschaltete Level (bleibt über Neuladen erhalten, für „Continue"). */
  get highestLevel(): number {
    try {
      const saved = Number(localStorage.getItem(Game.HIGHEST_LEVEL_KEY));
      return Number.isFinite(saved) && saved > 1 ? Math.floor(saved) : 1;
    } catch {
      return 1; // localStorage nicht verfügbar (z. B. privater Modus)
    }
  }

  /** Nächstes Level auswählen und Fortschritt speichern. */
  nextLevel(): number {
    if (this.status !== 'won') return this.level;

    this.level += 1;

    try {
      if (this.level > this.highestLevel) {
        localStorage.setItem(Game.HIGHEST_LEVEL_KEY, String(this.level));
      }
    } catch {
      // Falls localStorage nicht verfügbar ist
    }

    return this.level;
  }

  /** Böse Geister zählen nicht zum Fangziel. */
  private get huntable(): Ghost[] {
    return this.ghosts.filter((g) => g.type !== 'evil');
  }

  /** Aktueller Spielstand für die UI. */
  get snapshot(): GameSnapshot {
    return {
      ghostsLeft: this.huntable.filter((g) => !g.caught).length,
      ghostsTotal: this.huntable.length,
      score: this.score,
      time: this.time,
      status: this.status,
      level: this.level,
      uvOn: this.uvOn,
      battery: this.battery,
      paused: this.paused,
      // wird in main.ts aus xr/arSession.ts (updateTracking) überschrieben
      trackingLost: false,
    };
  }
}