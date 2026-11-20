import { describe, expect, it } from 'vitest';
import { toiletPathFromQr } from '../src/web/lib/qr';

const origin = 'https://blitzblank.eierman.cc';

describe('QR-Scanner', () => {
  it('nimmt Toiletten-Codes der eigenen Seite an', () => {
    expect(toiletPathFromQr('https://blitzblank.eierman.cc/t/altbau-jungs?k=abc123', origin)).toBe('/t/altbau-jungs?k=abc123');
  });

  it('lehnt fremde Seiten und andere Pfade ab', () => {
    expect(toiletPathFromQr('https://example.com/t/altbau-jungs?k=abc', origin)).toBeNull();
    expect(toiletPathFromQr('https://blitzblank.eierman.cc/admin', origin)).toBeNull();
    expect(toiletPathFromQr('https://blitzblank.eierman.cc/t/../admin', origin)).toBeNull();
    expect(toiletPathFromQr('kein link', origin)).toBeNull();
  });
});

import jsQR from 'jsqr';
import { encode } from 'uqr';

describe('QR-Erkennung (jsQR, wie auf dem iPhone)', () => {
  it('liest einen gedruckten Blitzblank-Code und leitet zur Toilette', () => {
    const url = 'https://blitzblank.eierman.cc/t/umkleide-2-maedchen?k=0123456789abcdef01234567';
    const { data } = encode(url, { ecc: 'M', border: 2 });
    // Matrix als Graustufenbild mit 8 px pro Modul rendern
    const px = 8;
    const size = data.length * px;
    const rgba = new Uint8ClampedArray(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dark = data[Math.floor(y / px)]![Math.floor(x / px)];
        const i = (y * size + x) * 4;
        rgba[i] = rgba[i + 1] = rgba[i + 2] = dark ? 0 : 255;
        rgba[i + 3] = 255;
      }
    }
    const read = jsQR(rgba, size, size, { inversionAttempts: 'dontInvert' });
    expect(read?.data).toBe(url);
    expect(toiletPathFromQr(read!.data, 'https://blitzblank.eierman.cc')).toBe('/t/umkleide-2-maedchen?k=0123456789abcdef01234567');
  });
});
