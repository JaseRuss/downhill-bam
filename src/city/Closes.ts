/** The closes of the Royal Mile, castle to palace, on the sides they're really on. */
const N: [number, string][] = [
  [30, "SEMPLE'S CLOSE"], [50, "MILNE'S COURT"], [70, 'JAMES COURT'], [108, "LADY STAIR'S CLOSE"], [163, "BYRES' CLOSE"], [180, "ADVOCATE'S CLOSE"], [200, "ROXBURGH'S CLOSE"], [218, "WARRISTON'S CLOSE"], [236, "MARY KING'S CLOSE"],
  [254, "CRAIG'S CLOSE"], [272, 'ANCHOR CLOSE'], [296, 'GEDDES ENTRY'], [312, 'OLD STAMP OFFICE CLOSE'], [404, "CARRUBBER'S CLOSE"], [414, "BAILIE FYFE'S CLOSE"], [430, "TRUNK'S CLOSE"], [456, 'MOROCCO LAND'], [470, 'SHOEMAKERS LAND'], [508, 'LITTLE LOCHEND CLOSE'], [538, "CAMPBELL'S CLOSE"], [558, 'WHITE HORSE CLOSE'],
];
const S: [number, string][] = [
  [32, "BRODIE'S CLOSE"], [66, "FISHER'S CLOSE"], [104, "RIDDLE'S COURT"], [228, 'OLD ASSEMBLY CLOSE'], [246, "BORTHWICK'S CLOSE"], [264, 'OLD FISHMARKET CLOSE'], [284, 'NEW ASSEMBLY CLOSE'], [308, "BELL'S WYND"], [326, 'STEVENLAW\'S CLOSE'], [398, "DICKSON'S CLOSE"],
  [418, 'TWEEDDALE COURT'], [432, "WORLD'S END CLOSE"], [462, "GENTLE'S ENTRY"], [482, 'BAKEHOUSE CLOSE'], [504, "WILSON'S COURT"], [522, 'SUGARHOUSE CLOSE'], [552, 'VALLEYFIELD CLOSE'],
];
/** The close nearest this spot on the short course, if there's one within a few metres. */
export function closeAt(s: number, side: 1 | -1) {
  const l = side < 0 ? N : S;
  let best: string | undefined, d = 9;
  for (const [at, n] of l) {
    if (Math.abs(at - s) < d) {
      d = Math.abs(at - s);
      best = n;
    }
  }
  return d < 6.5 ? best : undefined;
}
