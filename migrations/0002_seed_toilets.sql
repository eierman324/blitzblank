-- Toiletten der Schule, je Jungs und Mädchen.
-- qr_key ist zufällig; im Admin-Bereich lassen sich QR-Codes drucken und Schlüssel erneuern.

INSERT INTO toilets (slug, name, area, gender, sort, qr_key) VALUES
  ('altbau-jungs',        'Altbau Jungs',            'Altbau',                'jungs',    10, lower(hex(randomblob(12)))),
  ('altbau-maedchen',     'Altbau Mädchen',          'Altbau',                'maedchen', 11, lower(hex(randomblob(12)))),
  ('neubau-eg-jungs',     'Neubau EG Jungs',         'Neubau Erdgeschoss',    'jungs',    20, lower(hex(randomblob(12)))),
  ('neubau-eg-maedchen',  'Neubau EG Mädchen',       'Neubau Erdgeschoss',    'maedchen', 21, lower(hex(randomblob(12)))),
  ('neubau-2og-jungs',    'Physik (2. OG) Jungs',    'Neubau 2. OG (Physik)', 'jungs',    30, lower(hex(randomblob(12)))),
  ('neubau-2og-maedchen', 'Physik (2. OG) Mädchen',  'Neubau 2. OG (Physik)', 'maedchen', 31, lower(hex(randomblob(12)))),
  ('umkleide-1-jungs',    'Umkleide 1 Jungs',        'Neubau Umkleiden',      'jungs',    40, lower(hex(randomblob(12)))),
  ('umkleide-1-maedchen', 'Umkleide 1 Mädchen',      'Neubau Umkleiden',      'maedchen', 41, lower(hex(randomblob(12)))),
  ('umkleide-2-jungs',    'Umkleide 2 Jungs',        'Neubau Umkleiden',      'jungs',    42, lower(hex(randomblob(12)))),
  ('umkleide-2-maedchen', 'Umkleide 2 Mädchen',      'Neubau Umkleiden',      'maedchen', 43, lower(hex(randomblob(12))));
