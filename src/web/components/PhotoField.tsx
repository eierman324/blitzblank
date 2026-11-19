/**
 * Foto aufnehmen → verkleinern → sofort hochladen.
 * Sofort, weil bei Reinigungen die Zeit zwischen Vorher- und Nachher-Foto geprüft wird.
 */
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { api } from '../lib/api';
import { useDialog } from '../lib/dialog';
import { prepareImage } from '../lib/image';
import { IconCamera, IconCheck } from './icons';

interface Props {
  label: string;
  hint?: string;
  onChange: (photoId: string | null) => void;
  disabled?: boolean;
}

type State = { kind: 'leer' } | { kind: 'laedt'; preview: string } | { kind: 'fertig'; preview: string } | { kind: 'fehler'; message: string };

export function PhotoField({ label, hint, onChange, disabled }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const inputId = `photo-${useId()}`;
  const [state, setState] = useState<State>({ kind: 'leer' });
  const dialog = useDialog();

  useEffect(() => () => {
    if ('preview' in state) URL.revokeObjectURL(state.preview);
  }, [state]);

  async function handle(file: File | undefined) {
    if (!file) return;
    onChange(null);
    try {
      const blob = await prepareImage(file);
      const preview = URL.createObjectURL(blob);
      setState({ kind: 'laedt', preview });
      const { id } = await api.uploadPhoto(blob);
      setState({ kind: 'fertig', preview });
      onChange(id);
    } catch (e) {
      setState({ kind: 'fehler', message: 'Nicht hochgeladen. Tippen für ein neues Foto.' });
      await dialog.error(e, 'Foto nicht hochgeladen');
    } finally {
      if (input.current) input.current.value = '';
    }
  }

  const busy = state.kind === 'laedt';
  return (
    <div class={`photo photo--${state.kind}`}>
      <input
        ref={input}
        id={inputId}
        class="visually-hidden"
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled || busy}
        onChange={(e) => void handle((e.currentTarget as HTMLInputElement).files?.[0])}
      />
      <label for={inputId} class="photo__target">
        {'preview' in state ? (
          <img class="photo__img" src={state.preview} alt={`${label}: Vorschau`} />
        ) : (
          <span class="photo__empty">
            <IconCamera size={36} />
          </span>
        )}
        <span class="photo__caption">
          <strong>{label}</strong>
          <span>
            {state.kind === 'leer' && (hint ?? 'Tippen, um ein Foto aufzunehmen')}
            {state.kind === 'laedt' && 'Wird hochgeladen …'}
            {state.kind === 'fertig' && (
              <>
                <IconCheck size={16} /> Hochgeladen. Tippen zum Ersetzen.
              </>
            )}
            {state.kind === 'fehler' && state.message}
          </span>
        </span>
      </label>
    </div>
  );
}
