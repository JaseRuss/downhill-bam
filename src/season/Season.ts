/**
 * The Christmas update. All through December the whole game is Christmas: snow, dusk, fairy lights
 * and the rest. On 1 January, by the player's own clock, it goes back to normal. There is no switch.
 *
 * It's settled once per page load: textures, materials and models are all built one way or the other.
 */
export function inSeason(d = new Date()) {
  return d.getMonth() === 11;
}

export const XMAS = inSeason();
