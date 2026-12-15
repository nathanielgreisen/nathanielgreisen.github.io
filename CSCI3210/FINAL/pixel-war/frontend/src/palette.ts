export const recentColorLimit = 16;
export type Color = `#${string}`;

export function parseColor(value: unknown): Color | null {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
  return value.toUpperCase() as Color;
}
