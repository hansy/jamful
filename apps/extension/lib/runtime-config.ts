import { normalizeApiBase } from "./api-base";

export function getConfiguredApiBaseOrNull(): string | null {
  try {
    return normalizeApiBase(import.meta.env.WXT_API_BASE_URL, {
      mode: import.meta.env.DEV ? "development" : "production",
    });
  } catch {
    return null;
  }
}
