/**
 * Generování unikátních identifikátorů pro snímky, sekce a otázky.
 *
 * Dřív se všude používalo `${prefix}-${Date.now()}`, což při rychlém
 * přidání dvou položek (nebo v cyklu) vrací stejný řetězec a React
 * pak hlásí duplicitní klíče. Čítač zaručuje unikátnost v rámci
 * jedné relace, časové razítko zachovává čitelnost a řazení.
 */

let counter = 0;

export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  return `${prefix}-${Date.now()}-${counter}`;
}
