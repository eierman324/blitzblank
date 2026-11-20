/** Piktogramme im Stil von Sanitär-Beschilderung: gefüllte, einfache Formen. */
import type { SVGAttributes } from 'preact';

type P = SVGAttributes<SVGSVGElement> & { size?: number };

function Svg({ size = 24, children, ...rest }: P) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" {...rest}>
      {children}
    </svg>
  );
}

export const IconJungs = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="4" r="2.4" />
    <path d="M8.6 7.6h6.8c.9 0 1.6.7 1.6 1.6v5.6h-2v7.6h-2.3v-6.4h-1.4v6.4H9v-7.6H7V9.2c0-.9.7-1.6 1.6-1.6z" />
  </Svg>
);

export const IconMaedchen = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="4" r="2.4" />
    <path d="M9.6 7.6h4.8c.8 0 1.4.5 1.6 1.2l2.1 7.4h-3.3v6.2h-2.2v-6.2h-1.2v6.2H9.2v-6.2H5.9L8 8.8c.2-.7.8-1.2 1.6-1.2z" />
  </Svg>
);

export const IconAlle = (p: P) => (
  <Svg {...p}>
    <circle cx="7" cy="4.5" r="2" />
    <path d="M4.3 7.4h5.4c.7 0 1.3.6 1.3 1.3v4.6H9.4v6.3H7.6v-5.3H6.4v5.3H4.6v-6.3H3V8.7c0-.7.6-1.3 1.3-1.3z" />
    <circle cx="17" cy="4.5" r="2" />
    <path d="M15.1 7.4h3.8c.6 0 1.1.4 1.3 1l1.7 6h-2.7v5.2h-1.8v-5.2h-.8v5.2h-1.8v-5.2H12.1l1.7-6c.2-.6.7-1 1.3-1z" />
  </Svg>
);

export const IconHome = (p: P) => (
  <Svg {...p}>
    <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z" />
  </Svg>
);

export const IconFlag = (p: P) => (
  <Svg {...p}>
    <path d="M5 2h2v20H5zM8 3h11l-2.6 4.5L19 12H8z" />
  </Svg>
);

export const IconBroom = (p: P) => (
  <Svg {...p}>
    <path d="M18.6 2.2l1.4 1.4-6.2 6.2 1.7 1.7-1.4 1.4-.6-.6-6.8 6.8c-.8.8-2 1.4-3.2 1.6L2 20.9l.2-1.5c.2-1.2.8-2.4 1.6-3.2l6.8-6.8-.6-.6L11.4 7.4l1.7 1.7z" />
  </Svg>
);

export const IconTrophy = (p: P) => (
  <Svg {...p}>
    <path d="M7 2h10v2h4v3a5 5 0 0 1-4.6 5A6 6 0 0 1 13 15.9V19h4v3H7v-3h4v-3.1A6 6 0 0 1 7.6 12 5 5 0 0 1 3 7V4h4zm10 4v4.1A3 3 0 0 0 19 7.2V6zM5 6v1.2a3 3 0 0 0 2 2.9V6z" />
  </Svg>
);

export const IconUser = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="7" r="4.5" />
    <path d="M3 21c0-4.4 4-7.5 9-7.5s9 3.1 9 7.5z" />
  </Svg>
);

export const IconCamera = (p: P) => (
  <Svg {...p}>
    <path d="M8.5 4h7l1.5 2.5H21c.6 0 1 .4 1 1V19c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1V7.5c0-.6.4-1 1-1h4z" />
    <circle cx="12" cy="13" r="4" fill="var(--tile-raised)" />
    <circle cx="12" cy="13" r="2.4" />
  </Svg>
);

export const IconCheck = (p: P) => (
  <Svg {...p}>
    <path d="M9.5 16.2L4.8 11.5 3.4 12.9l6.1 6.1L21 7.5l-1.4-1.4z" />
  </Svg>
);

export const IconDoor = (p: P) => (
  <Svg {...p}>
    <path d="M5 2h14v20h-3v-1H8v1H5zm9 9.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2z" />
  </Svg>
);

export const IconQr = (p: P) => (
  <Svg {...p}>
    <path d="M3 3h8v8H3zm2 2v4h4V5zm8-2h8v8h-8zm2 2v4h4V5zM3 13h8v8H3zm2 2v4h4v-4zm9-2h2v2h-2zm2 2h2v2h-2zm-2 2h2v2h-2zm4 0h3v2h-3zm-2 2h2v3h-2zm4 1h3v2h-3zm1-6h2v3h-2z" />
  </Svg>
);

export const IconShield = (p: P) => (
  <Svg {...p}>
    <path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z" />
  </Svg>
);

export const IconWhatsapp = (p: P) => (
  <Svg {...p}>
    <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.9s.7-2.1 1-2.4c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.4.6-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 2 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.7-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.2z" />
  </Svg>
);

export function GenderIcon({ gender, size }: { gender: 'jungs' | 'maedchen' | 'alle'; size?: number }) {
  if (gender === 'jungs') return <IconJungs size={size} />;
  if (gender === 'maedchen') return <IconMaedchen size={size} />;
  return <IconAlle size={size} />;
}

/** Teilen-Symbol wie in Safari (Kasten mit Pfeil nach oben) */
export const IconShare = (p: P) => (
  <Svg {...p}>
    <path d="M12 2l4.5 4.5-1.4 1.4L13 5.8V15h-2V5.8L8.9 7.9 7.5 6.5z" />
    <path d="M5 10h4v2H7v8h10v-8h-2v-2h4v12H5z" />
  </Svg>
);

/** „Zum Home-Bildschirm“: Plus im Quadrat */
export const IconAddBox = (p: P) => (
  <Svg {...p}>
    <path d="M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm1 2v14h14V5zm6 3h2v3h3v2h-3v3h-2v-3H8v-2h3z" />
  </Svg>
);

/** Drei Punkte übereinander (Chrome-Menü) */
export const IconMore = (p: P) => (
  <Svg {...p}>
    <circle cx="12" cy="5" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="12" cy="19" r="2" />
  </Svg>
);
