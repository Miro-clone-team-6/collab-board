const SAME_ORIGIN_BASE = "http://local.invalid";

/**
 * Только путь этого сайта. Разбор через URL отсекает чужой origin,
 * `//`, обратный слеш и символы, которые парсер выкидывает до сравнения.
 */
export function safeNextPath(value: string | null): string {
  if (value === null) return "/";

  try {
    const url = new URL(value, SAME_ORIGIN_BASE);
    if (url.origin !== SAME_ORIGIN_BASE) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
