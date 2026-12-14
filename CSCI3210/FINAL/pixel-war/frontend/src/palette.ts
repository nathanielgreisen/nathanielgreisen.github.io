export const PALETTE = [
  '#FFFFFF', '#000000', '#FF4500', '#FFA800',
  '#FFD635', '#00A368', '#00CC78', '#7EED56',
  '#00756F', '#009EAA', '#2450A4', '#3690EA',
  '#51E9F4', '#811E9F', '#B44AC0', '#FF99AA',
] as const;
export type Color = `#${string}`;

export function parseColor(value: unknown): Color | null {
  if (typeof value !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(value)) return null;
  return value.toUpperCase() as Color;
}
