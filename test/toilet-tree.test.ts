import { describe, expect, it } from 'vitest';
import type { ToiletSummary } from '../src/shared/api';
import { buildToiletTree, toiletPath } from '../src/web/lib/toiletTree';

const rows: [string, string, string, ToiletSummary['gender']][] = [
  ['altbau-jungs', 'Altbau Jungs', 'Altbau', 'jungs'],
  ['altbau-maedchen', 'Altbau Mädchen', 'Altbau', 'maedchen'],
  ['neubau-eg-jungs', 'Neubau EG Jungs', 'Neubau Erdgeschoss', 'jungs'],
  ['neubau-eg-maedchen', 'Neubau EG Mädchen', 'Neubau Erdgeschoss', 'maedchen'],
  ['neubau-2og-jungs', 'Physik (2. OG) Jungs', 'Neubau 2. OG (Physik)', 'jungs'],
  ['neubau-2og-maedchen', 'Physik (2. OG) Mädchen', 'Neubau 2. OG (Physik)', 'maedchen'],
  ['umkleide-1-jungs', 'Umkleide 1 Jungs', 'Neubau Umkleiden', 'jungs'],
  ['umkleide-1-maedchen', 'Umkleide 1 Mädchen', 'Neubau Umkleiden', 'maedchen'],
  ['umkleide-2-jungs', 'Umkleide 2 Jungs', 'Neubau Umkleiden', 'jungs'],
  ['umkleide-2-maedchen', 'Umkleide 2 Mädchen', 'Neubau Umkleiden', 'maedchen'],
  ['sporthalle', 'Sporthalle', 'Neue Sporthalle', 'alle'],
];
const toilets = rows.map(([slug, name, area, gender]) => ({ slug, name, area, gender }) as ToiletSummary);

describe('Toiletten-Baum', () => {
  it('ordnet Gebäude › Ort › Jungs/Mädchen', () => {
    const tree = buildToiletTree(toilets);
    expect(tree.map((b) => b.label)).toEqual(['Altbau', 'Neubau', 'Neue Sporthalle']);
    expect(tree[0]!.places.map((p) => p.label)).toEqual([null]);
    expect(tree[1]!.places.map((p) => p.label)).toEqual(['Erdgeschoss', '2. OG (Physik)', 'Umkleide 1', 'Umkleide 2']);
    expect(tree[1]!.places.every((p) => p.toilets.length === 2)).toBe(true);
  });

  it('liefert den Pfad zur Auswahl', () => {
    expect(toiletPath(toilets, 'umkleide-2-maedchen')).toEqual(['Neubau', 'Umkleide 2', 'Mädchen']);
    expect(toiletPath(toilets, 'altbau-jungs')).toEqual(['Altbau', 'Jungs']);
    expect(toiletPath(toilets, 'gibts-nicht')).toBeNull();
  });
});
