import * as THREE from 'three';
import type { Look } from '../world/StreetMap';
import { tintFor, SurfaceName } from '../art/Surfaces';
import type { Stuff, Tint } from './Mesher';
import type { Face } from './Signs';

/** What each part of Edinburgh is built like, measured off photographs and the laser survey. */
export type Rng = () => number;
export const pick = <T>(r: Rng, a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(r() * a.length))];
export const within = (r: Rng, [a, b]: readonly [number, number]) => a + (b - a) * r();
export function weigh<T extends string>(r: Rng, w: Partial<Record<T, number>>): T {
  const e = Object.entries(w) as [T, number][];
  let t = r() * e.reduce((a, [, x]) => a + x, 0);
  for (const [k, x] of e) if ((t -= x) <= 0) return k;
  return e[e.length - 1][0];
}

const _c = new THREE.Color();
const tints = new Map<string, Tint>();
/** The tint that brings a surface's average to an sRGB colour. */
export function tint(m: SurfaceName, hex: string): Tint {
  const k = m + hex;
  let t = tints.get(k);
  if (!t) {
    tintFor(m, hex, _c);
    tints.set(k, (t = [_c.r, _c.g, _c.b]));
  }
  return t;
}
/** Plain paint in an sRGB colour. */
export function paint(hex: string): Tint {
  const k = 'p' + hex;
  let t = tints.get(k);
  if (!t) {
    _c.set(hex);
    tints.set(k, (t = [_c.r, _c.g, _c.b]));
  }
  return t;
}
export const mul = (t: Tint, k: number): Tint => [t[0] * k, t[1] * k, t[2] * k];
export const P = (hex: string): Stuff => ({ m: 'paint', t: paint(hex) });

export const IRON = P('#1c1f22'), LEAD = P('#6d747b'), CLAY = P('#a9673f'), CLAY2 = P('#c9a878'), WHITE = P('#e9e6dc'), DARK = P('#0b0c0d'), CAST = P('#23282c');

// ------------------------------------------------------------------ stone
export const STONES = {
  blonde: '#a99c84', buff: '#9f9480', grey: '#8d877b', greyer: '#7c786f', soot: '#6a655c', dark: '#575249', honey: '#b0976f', red: '#8e6655', pink: '#ab8b77', pale: '#bab1a0',
} as const;
export type StoneName = keyof typeof STONES;
export const HARLS = { white: '#e0dacb', cream: '#d6cdb2', ochre: '#c3a474', pink: '#c9a695', grey: '#aaa69c', buff: '#c9b48c', rust: '#ad8469', sage: '#aab09a', lemon: '#d9cc9f' } as const;
export type HarlName = keyof typeof HARLS;

export interface Style {
  /** Frontage, storeys above the shop, their height, and the height of the ground floor. */
  width: [number, number];
  floors: [number, number];
  fh: [number, number];
  gf: [number, number];
  /** Window spacing, width and height. */
  bay: [number, number];
  win: [number, number];
  winH: [number, number];
  wall: Partial<Record<'ashlar' | 'rubble' | 'harl', number>>;
  stone: Partial<Record<StoneName, number>>;
  harl?: Partial<Record<HarlName, number>>;
  /** Panes across and up each sash. */
  panes: { [k: string]: number };
  roof: Partial<Record<'along' | 'gablets' | 'gable' | 'mansard' | 'flat' | 'modern', number>>;
  crow: number;
  dormers: number;
  /** Chance of canted bays, of quoins at the corners, of a string course at each floor, of iron balconies. */
  bays: number;
  quoins: number;
  strings: number;
  balcony: number;
  cornice: 'plain' | 'heavy' | 'eaves';
  /** What's at street level. */
  ground: Partial<Record<'shops' | 'arches' | 'pub' | 'house' | 'blank' | 'garage', number>>;
  names: readonly string[];
  shopPaint: readonly string[];
  faces: readonly Face[];
  roofing?: 'slate' | 'pantile';
  turret?: number;
}

const TRAD = ['#12352a', '#152544', '#4c1119', '#151515', '#0f4545', '#33204a', '#1f3b26', '#5b2414', '#2d2f33', '#7c1417'];
const BRIGHT = ['#a71d22', '#d8a21c', '#1d5f9e', '#157a6b', '#c65a7c', '#e07a28', '#5a3a86', '#2f7d3a', '#c9c2ae', '#27809c'];
const HIGH = ['#101113', '#ece9e2', '#1a2a4c', '#8f1219', '#2b2d30', '#0f4d3c', '#d9d4c7', '#363a40'];
const LEITH = ['#1d4f8f', '#8d1c1f', '#17603f', '#d3b23c', '#2a2b2e', '#c24a22', '#5d2d74', '#e6e0d0', '#0f6d78', '#33434f'];
const SEASIDE = ['#1a4b7d', '#e8e4d8', '#0f5560', '#9b2020', '#23394f', '#d9c58a'];

const MILE = [
  'TARTAN TAT EMPORIUM', 'SHORTBREAD & SONS', 'HAGGIS TO GO', 'YE OLDE GIFTE SHOPPE', 'KILTS R ALSO US', 'WHISKY TASTING (MOSTLY)', 'GHOST TOURS — BOO!', 'CASHMERE-ISH', 'BAGPIPE REPAIRS',
  'NAE BOTHER CAFÉ', 'TABLET & TOFFEE', 'MAGNETS & MORE MAGNETS', 'SCOTCH EGG-SPERIENCE', 'SPORRAN SALE', "THE DEACON'S DEN", "McGONAGALL'S BAD POETRY", "DOG'S DINNER BISTRO", 'OCH AYE OPTICIANS',
  'PEELY WALLY TANNING', 'HAUD YER WHEESHT LIBRARY', 'DEEP FRIED EVERYTHING', 'BRAW BRAWS', 'FOG & FUDGE', 'CLAN NAME FINDER', 'SPOOKY CLOSE TOURS', 'THE CRAFTY THISTLE', 'WOOLLEN MILL (NOT A MILL)',
  'AULD REEKIE ROLLS', 'THE SCREAMING MARY', "BURKE'S & HAIR", 'THE JOLLY JUDGE', 'TWEED IN NEED',
  'THE WEE DRAM SHOP', 'POSTCARDS FROM THE HEDGE', "BLACKADDER'S LAND", 'THE SCONE AGE', 'IMPORTED LOCALLY', "MARY KING'S CLOSET", 'CELTIC KNOT SHOP', 'THE LUCKENBOOTH', 'SOUVENIR SITUATION',
  "DEACON BRODIE'S LOCKS", 'STOVIES & SONS', 'THE GOLDEN UNICORN', 'KNOX CLOCKS', 'PLAID TIDINGS', 'THE NESSIE OUTLET', 'GEORGIAN MILDEW', 'THE FUDGE JUDGE', 'CLOSE ENCOUNTERS',
  'HERITAGE BISCUITS', 'THE LAST SPORRAN', 'BUTTERY & BREEKS', 'WIZARD ADJACENT', 'THE THISTLE DO', 'ROYAL MILE AND A BIT',
];
export const STYLES: Record<Look, Style> = {
  // the Royal Mile and the streets that drop off it
  oldtown: {
    width: [6.5, 11], floors: [3, 5], fh: [2.75, 3.1], gf: [3.7, 4.2], bay: [2.15, 2.6], win: [0.98, 1.12], winH: [1.65, 1.9],
    wall: { rubble: 5, ashlar: 3.4, harl: 2.2 }, stone: { grey: 3, greyer: 2.4, buff: 2.4, soot: 1.2, blonde: 1.3, pink: 0.5 }, harl: { cream: 3, white: 2, ochre: 1.4, pink: 1, buff: 2, rust: 0.6 },
    panes: { '3x2': 7, '2x2': 1, '1x1': 1.4 }, roof: { along: 5, gablets: 2, gable: 2.6 }, crow: 0.45, dormers: 0.55, bays: 0, quoins: 0.45, strings: 0.25, balcony: 0, cornice: 'plain',
    ground: { shops: 8, arches: 1.5, pub: 1 }, names: MILE, shopPaint: TRAD, faces: ['roman', 'serif', 'fat', 'western', 'script'], turret: 0.25,
  },
  // Victorian baronial: crow-steps, turrets, tall narrow gablets
  cockburn: {
    width: [7, 11], floors: [3, 4], fh: [3.1, 3.5], gf: [4, 4.5], bay: [2.2, 2.7], win: [1.0, 1.15], winH: [2.0, 2.25],
    wall: { rubble: 5, ashlar: 4 }, stone: { blonde: 4, buff: 3, honey: 1.5, grey: 1.4 },
    panes: { '1x1': 6, '2x1': 2 }, roof: { gablets: 5, gable: 2.6, along: 2 }, crow: 0.7, dormers: 0.7, bays: 0.18, quoins: 0.4, strings: 0.9, balcony: 0, cornice: 'plain',
    ground: { shops: 9, arches: 1.4 }, names: ['VINYL FRONTIER', 'THE CROOKED CLOSE', 'INK & THISTLE TATTOO', 'BEADS & BOBS', 'STEPS TO NOWHERE', 'THE BACON SARNIE', 'GOTH IN SIXTY SECONDS', 'JUNK & DISORDERLY', 'LORD OF THE FRINGE', 'THE WRITERS’ BLOCK', 'HAIR TODAY', 'CAFÉ OF LAST RESORT', 'OLD MAPS, NEW PRICES', 'THE SPIRAL STAIR BAR', "THE STEEP STEP", "FLESHMARKET FLOWERS", "THE HALF MOON BAR", "BOARD GAME BORED", "THE CURVED SHELF"], shopPaint: BRIGHT, faces: ['fat', 'condensed', 'script', 'poster', 'serif'], turret: 0.75,
  },
  // George IV Bridge, the North and South Bridges, Bank Street
  bridges: {
    width: [9, 14], floors: [3, 5], fh: [3.1, 3.5], gf: [4.2, 4.7], bay: [2.5, 3.0], win: [1.12, 1.28], winH: [2.05, 2.35],
    wall: { ashlar: 9, rubble: 1 }, stone: { grey: 3, buff: 3, blonde: 2, greyer: 2, soot: 0.8 },
    panes: { '3x2': 3, '1x1': 4, '2x1': 1.5 }, roof: { along: 4, mansard: 2, flat: 2, gablets: 1 }, crow: 0.05, dormers: 0.7, bays: 0, quoins: 0.3, strings: 0.8, balcony: 0, cornice: 'heavy',
    ground: { shops: 8, arches: 2, pub: 1 }, names: ["THE ELEPHANT'S OFFICE", "BOBBY'S BONES", 'FRANKENSTEIN & CO', 'OVERDUE BOOKS', 'THE PEAR TREE-ISH', 'KEBAB MAHAL-ISH', 'STUDENT DEBT CAFÉ', 'CAPS, GOWNS & REGRETS', 'THE BRIDGE INN-BETWEEN', 'PIE IN THE SKY BISTRO', 'SECOND-HAND SECONDS', 'FIRST CLASS STAMPS', 'THE DOWN & UNDER BAR', 'PHONE CASES, PROBABLY', "THE WEE DUG BAR", "GREYFRIARS GRUB", "TOME RAIDERS", "THE BRIDGE BELOW", "MUSEUM PIECES", "LAST ORDERS, PLEASE", "SPECTRE SPECS", "THE CHAPTER HOUSE"], shopPaint: [...TRAD, ...HIGH], faces: ['roman', 'serif', 'condensed', 'deco'], turret: 0.3,
  },
  // Victoria Street and the West Bow: every shop a different colour
  victoria: {
    width: [6, 8.5], floors: [2, 3], fh: [2.9, 3.3], gf: [4.0, 4.6], bay: [2.1, 2.6], win: [1.02, 1.15], winH: [1.8, 2.1],
    wall: { rubble: 5, ashlar: 4, harl: 1 }, stone: { buff: 3, blonde: 2.6, grey: 2.4, greyer: 1 }, harl: { cream: 2, white: 1 },
    panes: { '3x2': 5, '1x1': 2 }, roof: { along: 3, gablets: 2.5, gable: 3 }, crow: 0.55, dormers: 0.6, bays: 0, quoins: 0.3, strings: 0.6, balcony: 0, cornice: 'plain',
    ground: { shops: 6, arches: 4 }, names: [], shopPaint: BRIGHT, faces: ['fat', 'serif', 'script', 'roman', 'western', 'condensed'], turret: 0.2,
  },
  grassmarket: {
    width: [6.5, 11], floors: [3, 4], fh: [2.75, 3.05], gf: [3.6, 4.0], bay: [2.1, 2.6], win: [1.0, 1.12], winH: [1.65, 1.85],
    wall: { rubble: 5, harl: 3, ashlar: 2 }, stone: { grey: 3, buff: 2.4, greyer: 1.6, blonde: 1.4 }, harl: { white: 3, cream: 3, ochre: 1, buff: 1.6, grey: 1 },
    panes: { '3x2': 6, '1x1': 1.4 }, roof: { along: 5, gablets: 2, gable: 2 }, crow: 0.4, dormers: 0.65, bays: 0, quoins: 0.35, strings: 0.2, balcony: 0, cornice: 'plain',
    ground: { pub: 6, shops: 3 }, names: ['THE LAST DROP', 'THE WHITE HART INN', 'THE BEEHIVE INN', "MAGGIE DICKSON'S", 'THE BLACK BULL', "FIDDLER'S ARMS", 'THE BOW BAR', 'GRASSMARKET GRILL', 'THE COVENANTER’S ARMS', 'OINK, ALLEGEDLY', 'THE HALF HANGIT INN', 'ARMSTRONG’S OLD CLOTHES', 'MARKET DAY CAFÉ', 'THE CATTLE PEN BAR', 'THE NOOSE & MONKEY', 'THE FIDDLER’S ELBOW', 'BIDDY’S OF THE BOW', 'THE DROVER’S REST', 'THE HANGMAN’S LUNCH', 'PORTEOUS & CO', 'THE WEE COO', 'HOT TODDY’S', 'THE CASTLE ROCK BAR', 'THE FARRIER'], shopPaint: ['#14181c', '#5a1218', '#12352a', '#152544', '#6b1f12', '#1d1d1f'], faces: ['roman', 'serif', 'fat', 'western'], turret: 0.2,
  },
  // the back of the castle: yards, garages and flats
  ksr: {
    width: [9, 15], floors: [1, 2], fh: [2.8, 3.1], gf: [3.6, 4.1], bay: [2.6, 3.3], win: [1.1, 1.35], winH: [1.45, 1.7],
    wall: { rubble: 5, harl: 3 }, stone: { grey: 3, greyer: 3, buff: 1 }, harl: { white: 2, grey: 2, buff: 1 },
    panes: { '2x2': 2, '1x1': 4 }, roof: { along: 5, flat: 1 }, crow: 0.1, dormers: 0.3, bays: 0, quoins: 0.2, strings: 0.1, balcony: 0, cornice: 'eaves',
    ground: { garage: 6, blank: 2, house: 2 }, names: ["KING'S STABLES LIVERY", 'CASTLE CAR PARK', "ST CUTHBERT'S HALL", 'M.O.T. (MOSTLY OK, THIS)', "THE FARRIER’S LOFT", "CAVE RAVES", "ROCKFALL INSURANCE"], shopPaint: ['#23425e', '#5b2414', '#2d3a30', '#3b3d40'], faces: ['condensed', 'poster'],
  },
  lothian: {
    width: [9, 13], floors: [3, 4], fh: [3.1, 3.5], gf: [4.0, 4.6], bay: [2.5, 3.0], win: [1.1, 1.25], winH: [2.0, 2.25],
    wall: { ashlar: 7, rubble: 2 }, stone: { buff: 3, blonde: 3, red: 1.4, grey: 2 },
    panes: { '1x1': 6, '2x1': 2 }, roof: { along: 4, mansard: 2, gablets: 1.5 }, crow: 0.1, dormers: 0.6, bays: 0.4, quoins: 0.2, strings: 0.8, balcony: 0, cornice: 'heavy',
    ground: { shops: 8, pub: 2 }, names: ['LOTHIAN ROAD CHIPPY', 'THE TRAVERSE BAR', 'THE SHAKESPEARE', 'USHER BY NAME', 'FILM HOOSE', 'BURLESQUE & CHIPS', 'THE INTERVAL BAR', 'CURTAIN UP CARPETS', 'ICE CREAM, AYE', 'THE STAGE DOOR INN', 'LATE NIGHT NOODLES', 'TICKETS (SOLD OUT)'], shopPaint: [...LEITH, '#151515'], faces: ['condensed', 'poster', 'fat', 'deco'], turret: 0.4,
  },
  // a jumble: Victorian palaces between 1960s concrete
  princes: {
    width: [11, 18], floors: [4, 5], fh: [3.3, 3.8], gf: [4.8, 5.4], bay: [2.6, 3.2], win: [1.25, 1.5], winH: [2.1, 2.5],
    wall: { ashlar: 9 }, stone: { pale: 3, blonde: 3, buff: 3, grey: 2, honey: 0.7 },
    panes: { '1x1': 7, '2x1': 1 }, roof: { flat: 3, mansard: 3, modern: 3.2, gablets: 1 }, crow: 0, dormers: 0.9, bays: 0.3, quoins: 0.3, strings: 1, balcony: 0.2, cornice: 'heavy',
    ground: { shops: 10 }, names: ["MACSPORRAN'S", 'THE KILTED MILE', 'TARTAN & TWEED', 'SHORTBREAD SUPERSTORE', 'GRAND HOTEL', 'BANK OF CALEDONIA', 'BOOKS & BAGPIPES', "JENNERATION X", 'MARKS & SPORRANS', 'HAGGIS & MUTTON', 'BOOTS (WELLIES)', 'PRIMARNI', "THE TARTAN DEPARTMENT", "H & HAGGIS", "GARDEN VIEW ROOMS", "NORTH BRITISH SHOES", "THE ONE O’CLOCK SHOP", "WAVERLEY BOOKSHOP", "UMBRELLAS AT ONCE", "THE FLORAL CLOCK CAFÉ", "SCOTT FREE PHONES", "BOATER & BROLLY"], shopPaint: HIGH, faces: ['deco', 'serif', 'poster', 'roman', 'condensed'],
  },
  newtown: {
    width: [8.5, 12], floors: [2, 3], fh: [3.2, 3.7], gf: [4.0, 4.4], bay: [2.6, 3.1], win: [1.15, 1.28], winH: [2.1, 2.45],
    wall: { ashlar: 9 }, stone: { grey: 3, buff: 3, blonde: 2, greyer: 1.4 },
    panes: { '3x2': 7, '1x1': 1.4 }, roof: { along: 6, flat: 1.2, mansard: 0.8 }, crow: 0, dormers: 0.5, bays: 0.08, quoins: 0, strings: 0.9, balcony: 0.4, cornice: 'heavy',
    ground: { house: 6, shops: 3 }, names: ['THE OYSTER BRAGGARTS', 'NEW TOWN, OLD MONEY', 'SOLICITORS & SONS', 'THE GEORGIAN MOUSE', 'WINE NOT', 'PILATES OF THE CARIBBEAN', 'THE GOOD SPOON', 'CHAMBERS & POTTS', 'A CLARET JUG', 'THE LETTING AGENT’S AGENT', 'CASHMERE & SONS', 'THE SECOND FLOOR CLUB', "MARGIN & CALL", "THE FEATHER QUILT", "TWEEDLE & DEED", "THE QUIET GALLERY", "RUGS OF DISTINCTION", "MONOCLES DIRECT"], shopPaint: ['#1a2336', '#20352b', '#151515', '#d9d4c7', '#4a1018'], faces: ['deco', 'serif', 'roman'],
  },
  leithst: {
    width: [11, 17], floors: [4, 5], fh: [3.1, 3.5], gf: [4.4, 5.0], bay: [2.8, 3.4], win: [1.4, 1.9], winH: [1.9, 2.3],
    wall: { ashlar: 7, harl: 2 }, stone: { pale: 4, blonde: 3, buff: 2 }, harl: { white: 2, grey: 2 },
    panes: { '1x1': 5 }, roof: { modern: 6, flat: 2, along: 1 }, crow: 0, dormers: 0.3, bays: 0, quoins: 0, strings: 0.8, balcony: 0, cornice: 'plain',
    ground: { shops: 10 }, names: ['ST JAMES HALF', 'OMNI-NOT', 'THE CONDUCTOR’S ELBOW', 'BURGER, BUT DEAR', 'GYM (EMPTY)', 'BAO WOW', 'THE PLAYHOUSE INN', 'ESCALATOR (OUT OF ORDER)', 'NOODLE ROOF', 'SPECS IN THE CITY', 'THE GLASS ELEVENSES', 'GREENSIDE GRILL', "LIFT GOING DOON", "ROBOT BURRITO", "THE TOP DECK", "CALTON HILLS & BILLS", "BOWLING, UPHILL"], shopPaint: HIGH, faces: ['poster', 'deco', 'condensed'],
  },
  // four-storey tenements with canted bays
  leith: {
    width: [9, 13], floors: [3, 3], fh: [3.1, 3.35], gf: [3.9, 4.3], bay: [2.4, 2.9], win: [1.1, 1.22], winH: [2.0, 2.2],
    wall: { ashlar: 6, rubble: 3, harl: 0.7 }, stone: { buff: 3, blonde: 3, grey: 2.4, greyer: 1.4, red: 0.7 }, harl: { buff: 1, white: 1 },
    panes: { '1x1': 6, '2x1': 2.4 }, roof: { along: 8, gablets: 1.4, mansard: 0.7 }, crow: 0.04, dormers: 0.25, bays: 0.5, quoins: 0.15, strings: 0.7, balcony: 0, cornice: 'heavy',
    ground: { shops: 8, pub: 1.4, house: 1.4 }, names: ['LEITH WALK FISH BAR', 'PIER PLACE KEBABS', 'CURL UP & DYE', 'POLSKI SKLEP', 'BOOKIES', 'VINTAGE (OLD) FURNITURE', 'TATTOO PARLOUR', 'CHARITY SHOP', 'THE WINDSOR BAR', 'SUNSHINE LAUNDERETTE', 'VAPE EXPECTATIONS', 'LOBSTER-ISH', 'THE PROCLAIMERS’ REST', 'BIKE KITCHEN', 'WOK THIS WAY', 'ORGANIC, SOMEHOW', "ELECTRICAL (USED)", "THE TOLL HOOSE", "SCALES & FADES", "DICE & SLICE", "KNOT YOUR CARPETS", "PERSIAN RUG(ISH)", "CORNER SHOP (MIDDLE)", "TAILOR SWIFT", "THE BOUNDARY BAR", "LEITH’S LAST VIDEO", "PIZZA THE ACTION", "BAKER’S DOZENISH", "THAI ME UP", "REPAIRS WHILE YOU WEEP"], shopPaint: LEITH, faces: ['condensed', 'poster', 'fat', 'script', 'deco'], turret: 0.45,
  },
  junction: {
    width: [8.5, 13], floors: [2, 3], fh: [3.0, 3.3], gf: [3.7, 4.1], bay: [2.4, 3.0], win: [1.05, 1.2], winH: [1.8, 2.05],
    wall: { ashlar: 4, rubble: 4, harl: 2 }, stone: { grey: 3, buff: 3, greyer: 2, red: 1.4 }, harl: { white: 2, buff: 1, grey: 2 },
    panes: { '1x1': 6, '2x1': 2 }, roof: { along: 9, gablets: 1, flat: 0.8 }, crow: 0.05, dormers: 0.3, bays: 0.25, quoins: 0.2, strings: 0.5, balcony: 0, cornice: 'plain',
    ground: { shops: 8, pub: 1.6, house: 1.6 }, names: ['THE PERSEVERANCE BAR', 'DOCKERS’ DOUGHNUTS', 'JUNCTION BOXES', 'LEITH CARPETS (CLOSING DOWN SINCE 1987)', 'GREGGS-ISH', 'CASH FOR TAT', 'SHORE THING', 'THE WEE CHANDLER', 'CENTRAL BAR NONE', 'KIRKGATE KEBABS', 'THE FOOT OF THE WOK', 'NEWSAGENT & OLDSAGENT', 'THE BANANA FLAT WHITE', 'ROPES, KNOTS & YARNS', 'LEITH LOAF', 'THE VOLUNTEER’S ARMS', "THE SAILOR’S KNOT", "PHO GET IT", "ANCHOR PAWN", "KEYS CUT, CORNERS TOO", "THE BONDED BAR", "LEITH DOCKS & SOCKS", "THE TIN KIRK CAFÉ"], shopPaint: LEITH, faces: ['condensed', 'poster', 'fat'], turret: 0.35,
  },
  // white harl, painted margins and red pantiles
  newhaven: {
    width: [6.5, 10], floors: [1, 2], fh: [2.6, 2.9], gf: [3.0, 3.4], bay: [2.3, 2.9], win: [0.98, 1.1], winH: [1.45, 1.65],
    wall: { harl: 7, rubble: 3 }, stone: { grey: 2, buff: 3, blonde: 1 }, harl: { white: 5, cream: 3, ochre: 0.7, sage: 0.6, lemon: 0.8 },
    panes: { '3x2': 3, '2x2': 1, '1x1': 3 }, roof: { along: 7, gable: 2 }, crow: 0.45, dormers: 0.35, bays: 0, quoins: 0.3, strings: 0.05, balcony: 0, cornice: 'eaves',
    ground: { house: 6, shops: 2.4, pub: 1.6 }, names: ['NEWHAVEN FISH MARKET', 'THE OLD CHAIN PIER', 'STARBANK INN', 'HARBOUR CHIPPY', 'CREEL LIFE', 'GULLS JUST WANNA HAVE FUN', 'THE PEACOCK-ISH INN', 'FISHWIVES & CO', 'THE LIGHTHOUSE KEEPER’S LUNCH', 'BUOYS & GILLS', 'COD ALMIGHTY', 'THE LOOKOUT CAFÉ', "THE SMOKED KIPPER", "TWO NETS", "LIFEBOAT & SONS", "HADDOCK & HEDGE", "CHAIN PIER CHANDLERY"], shopPaint: SEASIDE, faces: ['condensed', 'serif', 'fat'], roofing: 'pantile',
  },
};
