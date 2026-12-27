import { createStore } from "zustand/vanilla";

export type AccessSession = {
  accessToken: string | null;
  expiresAt: number | null;
  generation: number;
  loggingOut: boolean;
};

const accessTokenStore = createStore<AccessSession>(() => ({
  accessToken: null,
  expiresAt: null,
  generation: 0,
  loggingOut: false,
}));

export function getAccessSession(): AccessSession {
  return accessTokenStore.getState();
}

/** Access-токен живёт только в памяти вкладки: после перезагрузки его нет. */
export function getAccessToken(): string | null {
  return accessTokenStore.getState().accessToken;
}

export function setAccessToken(token: string): void {
  accessTokenStore.setState(({ generation }) => ({
    accessToken: token,
    expiresAt: null,
    generation: generation + 1,
    loggingOut: false,
  }));
}

export function setRefreshedAccessToken(token: string, expiresAt: number): void {
  accessTokenStore.setState({ accessToken: token, expiresAt });
}

export function clearAccessToken(): void {
  accessTokenStore.setState(({ generation }) => ({
    accessToken: null,
    expiresAt: null,
    generation: generation + 1,
    loggingOut: false,
  }));
}

export function setLoggingOut(loggingOut: boolean): void {
  accessTokenStore.setState({ loggingOut });
}

export const subscribeAccessSession = accessTokenStore.subscribe;

export function subscribeAccessToken(
  listener: (accessToken: string | null, previous: string | null) => void,
): () => void {
  return accessTokenStore.subscribe((state, previous) => {
    listener(state.accessToken, previous.accessToken);
  });
}
