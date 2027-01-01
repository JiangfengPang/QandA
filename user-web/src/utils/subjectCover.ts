// An illustration can be printed in different colours and with either orientation.
// Seed the artwork with the persistent subject ID, so edits and sorting never reshuffle it.
export function subjectCoverStyle(id: string, color?: string | null) {
  let seed = 0;
  for (const char of id) seed = (Math.imul(31, seed) + char.charCodeAt(0)) >>> 0;

  const value = color?.trim() || '';
  const tint = /^(?:#[0-9a-f]{3,4}|#[0-9a-f]{6}|#[0-9a-f]{8}|rgba?\([\d.,%\s/]+\))$/i.test(value)
    && (typeof CSS === 'undefined' || CSS.supports('color', value))
    ? value
    : undefined;
  return {
    '--cover-x': ((seed >>> 1) % 5) * 25 + '%',
    '--cover-direction': seed % 2 ? '-1' : '1',
    '--cover-accent': `hsl(${(seed * 137) % 360} 54% 49%)`,
    '--cover-tint': tint
  };
}
