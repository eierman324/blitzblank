/**
 * Der Schlossanzeiger einer Toilettentür (offen/geschlossen) – hier für den Zustand der Toilette.
 * Farbe allein trägt nie die Information: es steht immer ein Wort dabei.
 */
import type { ToiletCondition } from '../../shared/api';

const LABELS: Record<ToiletCondition, string> = {
  gut: 'Offen',
  gemeldet: 'Gemeldet',
  kritisch: 'Kritisch',
  geschlossen: 'Geschlossen',
};

export const CONDITION_TEXT: Record<ToiletCondition, string> = {
  gut: 'Offen, nichts gemeldet',
  gemeldet: 'Offen, es wurde etwas gemeldet',
  kritisch: 'Offen, aber in schlechtem Zustand',
  geschlossen: 'Geschlossen',
};

export function LockIndicator({ condition, large = false }: { condition: ToiletCondition; large?: boolean }) {
  return (
    <span class={`lock lock--${condition}${large ? ' lock--large' : ''}`} title={CONDITION_TEXT[condition]}>
      <span class="lock__window" aria-hidden="true">
        <span class="lock__disc" />
      </span>
      <span class="lock__label">{LABELS[condition]}</span>
    </span>
  );
}
