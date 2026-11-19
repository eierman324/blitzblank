-- Toiletten der Schule: je Jungs und Maedchen.
-- Annahme: Umkleide 1 und 2 gibt es ebenfalls je Jungs/Maedchen. Bei Bedarf per neuer Migration anpassen.

INSERT INTO toilets (slug, name, location, gender) VALUES
  ('altbau-jungs',        'Altbau Jungs',                  'Altbau',              'jungs'),
  ('altbau-maedchen',     'Altbau Mädchen',                'Altbau',              'maedchen'),
  ('neubau-eg-jungs',     'Neubau EG Jungs',               'Neubau EG',           'jungs'),
  ('neubau-eg-maedchen',  'Neubau EG Mädchen',             'Neubau EG',           'maedchen'),
  ('neubau-2og-jungs',    'Neubau 2. OG (Physik) Jungs',   'Neubau 2. OG',        'jungs'),
  ('neubau-2og-maedchen', 'Neubau 2. OG (Physik) Mädchen', 'Neubau 2. OG',        'maedchen'),
  ('umkleide-1-jungs',    'Neubau Umkleide 1 Jungs',       'Neubau Umkleide 1',   'jungs'),
  ('umkleide-1-maedchen', 'Neubau Umkleide 1 Mädchen',     'Neubau Umkleide 1',   'maedchen'),
  ('umkleide-2-jungs',    'Neubau Umkleide 2 Jungs',       'Neubau Umkleide 2',   'jungs'),
  ('umkleide-2-maedchen', 'Neubau Umkleide 2 Mädchen',     'Neubau Umkleide 2',   'maedchen');
