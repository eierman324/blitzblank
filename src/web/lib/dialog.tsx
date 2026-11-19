/**
 * Popups für alles Wichtige: Ergebnisse (mit Punktestempel), Fehler, Rückfragen, Eingaben.
 * Kleinigkeiten ("Gespeichert") kommen als kurze Einblendung oben.
 *
 * Nutzt das native <dialog>: Fokus bleibt im Popup, Escape schließt, Screenreader erkennen es.
 */
import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ActionResult } from '../../shared/api';
import { errorText } from './errors';
import { navigate } from './router';

export type DialogTone = 'info' | 'ok' | 'warn' | 'error';

export interface DialogAction {
  id: string;
  label: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'quiet';
  /** Navigiert nach dem Klick dorthin. */
  href?: string;
}

export interface DialogSpec {
  title: string;
  body?: ComponentChildren;
  tone?: DialogTone;
  /** Zeigt den Punktestempel. */
  points?: number;
  actions?: DialogAction[];
  /** Eingabefeld; der Wert kommt im Ergebnis zurück. */
  input?: { label: string; initial?: string; placeholder?: string; mustEqual?: string; type?: 'text' | 'number' };
  /** Escape/Klick daneben schließt mit action "cancel". Standard: true */
  dismissible?: boolean;
}

export interface DialogResult {
  action: string;
  value: string;
}

interface Pending {
  spec: DialogSpec;
  resolve: (r: DialogResult) => void;
}

interface Toast {
  id: number;
  text: string;
  tone: DialogTone;
}

interface DialogApi {
  show: (spec: DialogSpec) => Promise<DialogResult>;
  alert: (title: string, body?: ComponentChildren, tone?: DialogTone) => Promise<void>;
  error: (e: unknown, title?: string) => Promise<void>;
  confirm: (o: { title: string; body?: ComponentChildren; confirmLabel: string; danger?: boolean; cancelLabel?: string }) => Promise<boolean>;
  prompt: (o: { title: string; body?: ComponentChildren; label: string; initial?: string; confirmLabel: string; type?: 'text' | 'number'; mustEqual?: string; danger?: boolean }) => Promise<string | null>;
  /** Ergebnis einer Aktion; gibt die gewählte Aktion zurück. */
  result: (r: ActionResult, actions?: DialogAction[]) => Promise<string>;
  toast: (text: string, tone?: DialogTone) => void;
}

const DialogContext = createContext<DialogApi | null>(null);

export function useDialog(): DialogApi {
  const api = useContext(DialogContext);
  if (!api) throw new Error('DialogProvider fehlt');
  return api;
}

const OK: DialogAction[] = [{ id: 'ok', label: 'OK', variant: 'primary' }];

export function DialogProvider({ children }: { children: ComponentChildren }) {
  const [queue, setQueue] = useState<Pending[]>([]);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);

  const show = useCallback(
    (spec: DialogSpec) => new Promise<DialogResult>((resolve) => setQueue((q) => [...q, { spec, resolve }])),
    [],
  );

  const toast = useCallback((text: string, tone: DialogTone = 'ok') => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3500);
  }, []);

  const api = useMemo<DialogApi>(
    () => ({
      show,
      toast,
      alert: async (title, body, tone = 'info') => {
        await show({ title, body, tone });
      },
      error: async (e, title = 'Das hat nicht geklappt') => {
        await show({ title, body: errorText(e), tone: 'error' });
      },
      confirm: async ({ title, body, confirmLabel, danger, cancelLabel = 'Abbrechen' }) => {
        const r = await show({
          title,
          body,
          tone: danger ? 'warn' : 'info',
          actions: [
            { id: 'ok', label: confirmLabel, variant: danger ? 'danger' : 'primary' },
            { id: 'cancel', label: cancelLabel, variant: 'quiet' },
          ],
        });
        return r.action === 'ok';
      },
      prompt: async ({ title, body, label, initial, confirmLabel, type, mustEqual, danger }) => {
        const r = await show({
          title,
          body,
          tone: danger ? 'warn' : 'info',
          input: { label, initial, type, mustEqual },
          actions: [
            { id: 'ok', label: confirmLabel, variant: danger ? 'danger' : 'primary' },
            { id: 'cancel', label: 'Abbrechen', variant: 'quiet' },
          ],
        });
        return r.action === 'ok' ? r.value : null;
      },
      result: async (r, actions) => {
        const tone: DialogTone = r.status === 'abgelehnt' ? 'error' : r.points > 0 ? 'ok' : 'info';
        const title =
          r.status === 'abgelehnt' ? 'Nicht angenommen' : r.points > 0 ? 'Geschafft!' : r.status === 'pruefung' ? 'Wird geprüft' : 'Erledigt';
        const res = await show({ title, body: r.message, tone, points: r.points > 0 ? r.points : undefined, actions: actions ?? OK });
        return res.action;
      },
    }),
    [show, toast],
  );

  const current = queue[0];
  const close = (r: DialogResult) => {
    if (!current) return;
    current.resolve(r);
    setQueue((q) => q.slice(1));
  };

  return (
    <DialogContext.Provider value={api}>
      {children}
      {current ? <DialogView key={queue.length + current.spec.title} spec={current.spec} onClose={close} /> : null}
      <div class="toasts" aria-live="polite" role="status">
        {toasts.map((t) => (
          <div key={t.id} class={`toast toast--${t.tone}`}>
            {t.text}
          </div>
        ))}
      </div>
    </DialogContext.Provider>
  );
}

function DialogView({ spec, onClose }: { spec: DialogSpec; onClose: (r: DialogResult) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [value, setValue] = useState(spec.input?.initial ?? '');
  const actions = spec.actions ?? OK;
  const dismissible = spec.dismissible ?? true;
  const inputBlocks = spec.input?.mustEqual !== undefined && value.trim() !== spec.input.mustEqual;

  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  function finish(action: DialogAction | 'cancel') {
    ref.current?.close();
    if (action === 'cancel') return onClose({ action: 'cancel', value });
    onClose({ action: action.id, value: value.trim() });
    if (action.href) navigate(action.href);
  }

  const titleId = 'dialog-title';
  const tone = spec.tone ?? 'info';
  return (
    <dialog
      ref={ref}
      class={`dialog dialog--${tone}`}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (dismissible) finish('cancel');
      }}
      onClick={(e) => {
        // Klick auf den abgedunkelten Hintergrund
        if (dismissible && e.target === ref.current) finish('cancel');
      }}
    >
      <form
        class="dialog__inner"
        method="dialog"
        onSubmit={(e) => {
          e.preventDefault();
          const primary = actions.find((a) => a.variant === 'primary' || a.variant === 'danger') ?? actions[0]!;
          if (!inputBlocks) finish(primary);
        }}
      >
        {spec.points ? (
          <div class="stamp" aria-hidden="true">
            <span class="stamp__value">+{spec.points}</span>
            <span class="stamp__unit">{spec.points === 1 ? 'Punkt' : 'Punkte'}</span>
          </div>
        ) : null}
        <h2 id={titleId} class="dialog__title">
          {spec.title}
          {spec.points ? <span class="visually-hidden"> +{spec.points} Punkte</span> : null}
        </h2>
        {spec.body ? <div class="dialog__body">{spec.body}</div> : null}
        {spec.input ? (
          <label class="field">
            <span class="field__label">{spec.input.label}</span>
            <input
              class="input"
              type="text"
              inputMode={spec.input.type === 'number' ? 'decimal' : undefined}
              value={value}
              placeholder={spec.input.placeholder}
              autoFocus
              autoComplete="off"
              onInput={(e) => setValue(e.currentTarget.value)}
            />
          </label>
        ) : null}
        <div class="dialog__actions">
          {actions.map((a, i) => (
            <button
              key={a.id}
              type={i === 0 ? 'submit' : 'button'}
              class={`btn btn--${a.variant ?? 'secondary'}`}
              disabled={inputBlocks && a.id === 'ok'}
              autoFocus={!spec.input && i === 0}
              onClick={(e) => {
                e.preventDefault();
                if (inputBlocks && a.id === 'ok') return;
                finish(a);
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
      </form>
    </dialog>
  );
}
