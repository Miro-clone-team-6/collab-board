import { createStore } from "zustand/vanilla";

type AccessTokenState = {
  accessToken: string | null;
};

const accessTokenStore = createStore<AccessTokenState>(() => ({
  accessToken: null,
}));

/** Access-токен живёт только в памяти вкладки: после перезагрузки его нет. */
export function getAccessToken(): string | null {
  return accessTokenStore.getState().accessToken;
}

export function setAccessToken(token: string): void {
  accessTokenStore.setState({ accessToken: token });
}

export function clearAccessToken(): void {
  accessTokenStore.setState({ accessToken: null });
}

export function subscribeAccessToken(
  listener: (accessToken: string | null, previous: string | null) => void,
): () => void {
  return accessTokenStore.subscribe((state, previous) => {
    listener(state.accessToken, previous.accessToken);
  });
}
