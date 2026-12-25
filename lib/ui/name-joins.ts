/** The whole join is a message so punctuation and spacing belong to the locale. */
export const NAME_JOIN = '{first}, {second}';
export function joinNames(values: (string | null | undefined)[], words: Record<string, string> = {}): string {
  return values.filter((value): value is string => !!value).reduce((first, second) => first ?
    (words[NAME_JOIN] ?? NAME_JOIN).replace(/\{(first|second)\}/g, (_, key) => key === 'first' ? first : second) : second, '');
}

/** Building, site and area for one place line, without saying the site name twice ("Marina Exchange, Tower B" already names Marina Exchange). */
export function placeParts(building?: string | null, site?: string | null, area?: string | null): string[] {
  const has = (whole: string, part: string) => whole.toLowerCase().includes(part.toLowerCase());
  const keepSite = !!site && !(building && has(building, site));
  const keepBuilding = !!building && !(site && keepSite && has(site, building));
  return [keepBuilding ? building! : null, keepSite ? site! : null, area ?? null].filter((v): v is string => !!v);
}
