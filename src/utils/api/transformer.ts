import camelcaseKeys from "camelcase-keys";

export const toCamelCase = (obj: unknown): unknown => {
  return camelcaseKeys(obj as Record<string, unknown>, { deep: true });
};
