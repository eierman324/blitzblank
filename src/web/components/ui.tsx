import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';
import type { ActionResult } from '../../shared/api';
import { pointsLabel } from '../lib/format';
import { Link } from '../lib/router';

type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type'> & {
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  busy?: boolean;
  type?: 'button' | 'submit';
};

export function Button({ variant = 'primary', busy, children, disabled, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} class={`btn btn--${variant}`} disabled={disabled || busy} aria-busy={busy} {...rest}>
      {busy ? <span class="spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

export function ButtonLink({ href, variant = 'primary', children }: { href: string; variant?: 'primary' | 'secondary' | 'quiet'; children: ComponentChildren }) {
  return (
    <Link href={href} class={`btn btn--${variant}`}>
      {children}
    </Link>
  );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn' | 'error' | 'ok'; children: ComponentChildren }) {
  return (
    <div class={`notice notice--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function Loading({ label = 'Lädt …' }: { label?: string }) {
  return (
    <p class="loading" role="status">
      <span class="spinner" aria-hidden="true" /> {label}
    </p>
  );
}

export function PageTitle({ children, sub }: { children: ComponentChildren; sub?: ComponentChildren }) {
  return (
    <header class="page-title">
      <h1>{children}</h1>
      {sub ? <p>{sub}</p> : null}
    </header>
  );
}

/** Ergebnis einer Aktion. Bei Punkten "stempelt" die Zahl einmal auf – die eine Animation der App. */
export function ResultPanel({ result, children }: { result: ActionResult; children?: ComponentChildren }) {
  const tone = result.status === 'abgelehnt' ? 'rejected' : result.points > 0 ? 'won' : 'pending';
  return (
    <section class={`result result--${tone}`} aria-live="polite">
      {result.points > 0 ? (
        <div class="stamp" aria-label={pointsLabel(result.points)}>
          <span class="stamp__value">+{result.points}</span>
          <span class="stamp__unit">{result.points === 1 ? 'Punkt' : 'Punkte'}</span>
        </div>
      ) : null}
      <p class="result__message">{result.message}</p>
      {children ? <div class="result__actions">{children}</div> : null}
    </section>
  );
}

export function Field({ label, hint, children, id }: { label: string; hint?: string; id: string; children: ComponentChildren }) {
  return (
    <div class="field">
      <label for={id} class="field__label">
        {label}
      </label>
      {children}
      {hint ? <p class="field__hint">{hint}</p> : null}
    </div>
  );
}
