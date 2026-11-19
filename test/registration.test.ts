import { describe, expect, it } from 'vitest';
import { registrationAllowed } from '../src/worker/domain/auth';

describe('Neues Konto anlegen', () => {
  it('ist ohne WhatsApp-Pflicht immer erlaubt', () => {
    expect(registrationAllowed({ requireWhatsapp: false, whatsappEnabled: true, hasPhone: false })).toBe(true);
  });
  it('braucht bei WhatsApp-Pflicht eine verknüpfte Nummer', () => {
    expect(registrationAllowed({ requireWhatsapp: true, whatsappEnabled: true, hasPhone: false })).toBe(false);
    expect(registrationAllowed({ requireWhatsapp: true, whatsappEnabled: true, hasPhone: true })).toBe(true);
  });
  it('sperrt niemanden aus, wenn WhatsApp gar nicht eingerichtet ist', () => {
    expect(registrationAllowed({ requireWhatsapp: true, whatsappEnabled: false, hasPhone: false })).toBe(true);
  });
});
