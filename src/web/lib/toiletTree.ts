import type { ToiletSummary } from '../../shared/api';

/**
 * Ordnet die Toiletten als Baum: Gebäude › Ort › Jungs/Mädchen.
 *
 * Abgeleitet aus `area` und `name`, ohne extra Datenbankfelder:
 * - Gebäude: das erste Wort des Gebäudeteils, wenn mehrere Gebäudeteile damit anfangen
 *   („Neubau Erdgeschoss“, „Neubau Umkleiden“ → „Neubau“), sonst der ganze Gebäudeteil.
 * - Ort: der Name ohne Jungs/Mädchen. Teilen sich mehrere Orte einen Gebäudeteil
 *   (Umkleide 1 und 2), bleibt der Name; sonst ist der Gebäudeteil ohne Gebäude kürzer und klarer.
 * - Ist der Gebäudeteil das Gebäude selbst (Altbau), entfällt die Ort-Ebene.
 * Die Reihenfolge der API (Sortierspalte) bleibt erhalten.
 */

export interface TreePlace {
  key: string;
  /** null: keine eigene Ebene, die Toiletten hängen direkt am Gebäude */
  label: string | null;
  toilets: ToiletSummary[];
}

export interface TreeBuilding {
  label: string;
  places: TreePlace[];
}

const GENDER_SUFFIX = /\s+(Jungs|Mädchen|Maedchen)$/i;

export function genderLabel(t: ToiletSummary): string {
  if (t.gender === 'jungs') return 'Jungs';
  if (t.gender === 'maedchen') return 'Mädchen';
  return t.name;
}

function firstWord(s: string): string {
  return s.trim().split(/\s+/)[0] ?? s;
}

export function buildToiletTree(toilets: ToiletSummary[]): TreeBuilding[] {
  // Wie viele verschiedene Gebäudeteile beginnen mit demselben Wort?
  const areasByWord = new Map<string, Set<string>>();
  for (const t of toilets) {
    const w = firstWord(t.area);
    areasByWord.set(w, (areasByWord.get(w) ?? new Set()).add(t.area));
  }
  const buildingOf = (area: string) => {
    const w = firstWord(area);
    return area === w || (areasByWord.get(w)?.size ?? 0) > 1 ? w : area;
  };

  // Orte je Gebäudeteil, um zu wissen, ob der Gebäudeteil allein den Ort benennt
  const placesByArea = new Map<string, Set<string>>();
  const placeOf = (t: ToiletSummary) => t.name.replace(GENDER_SUFFIX, '').trim() || t.name;
  for (const t of toilets) placesByArea.set(t.area, (placesByArea.get(t.area) ?? new Set()).add(placeOf(t)));

  const buildings = new Map<string, Map<string, TreePlace>>();
  for (const t of toilets) {
    const building = buildingOf(t.area);
    const rest = t.area === building ? '' : t.area.slice(building.length).trim();
    const place = placeOf(t);
    let label: string | null;
    if (!rest && (place === building || placesByArea.get(t.area)?.size === 1)) label = null;
    else if ((placesByArea.get(t.area)?.size ?? 0) > 1) label = place.startsWith(`${building} `) ? place.slice(building.length + 1) : place;
    else label = rest || place;

    const places = buildings.get(building) ?? new Map<string, TreePlace>();
    buildings.set(building, places);
    const key = `${t.area}|${label ?? ''}`;
    const entry = places.get(key) ?? { key, label, toilets: [] };
    entry.toilets.push(t);
    places.set(key, entry);
  }

  return [...buildings.entries()].map(([label, places]) => ({ label, places: [...places.values()] }));
}

/** „Neubau › Umkleide 1 › Mädchen“ */
export function toiletPath(toilets: ToiletSummary[], slug: string): string[] | null {
  for (const b of buildToiletTree(toilets)) {
    for (const p of b.places) {
      const t = p.toilets.find((x) => x.slug === slug);
      if (t) return [b.label, ...(p.label ? [p.label] : []), genderLabel(t)];
    }
  }
  return null;
}
