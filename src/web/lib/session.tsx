import { createContext, type ComponentChildren } from 'preact';
import { useCallback, useContext, useEffect, useState } from 'preact/hooks';
import type { Me, PublicConfig } from '../../shared/api';
import { api } from './api';
import { ApiFailure } from './errors';

interface SessionState {
  /** undefined = lädt, null = nicht angemeldet */
  me: Me | null | undefined;
  config: PublicConfig | null;
  refresh: () => Promise<void>;
  setMe: (me: Me | null) => void;
}

const SessionContext = createContext<SessionState>({ me: undefined, config: null, refresh: async () => {}, setMe: () => {} });

export function SessionProvider({ children }: { children: ComponentChildren }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [config, setConfig] = useState<PublicConfig | null>(null);

  const refresh = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch (e) {
      if (e instanceof ApiFailure && (e.status === 401 || e.status === 403)) setMe(null);
      else setMe((prev) => (prev === undefined ? null : prev));
    }
  }, []);

  useEffect(() => {
    void refresh();
    api.config().then(setConfig, () => setConfig(null));
  }, [refresh]);

  return <SessionContext.Provider value={{ me, config, refresh, setMe }}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
