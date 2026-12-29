import { art, flipX, flipY, lay, lean, rimmed, turn, type Backdrop, type Foe, type Rows, type StoryArt } from "../compose";

// Arc 1: a tower of borrowed pipes and plate
const box = art(`
...........HHHHHHHHHHHH....
.......HHHHWWWWWWWWWWWSS...
.HHHHHHWWWWWWWWWWWWWWWWSS..
HWWWWWWWWWWWWWWWWWWWWWWSSS.
HWSWWWWSWWWWWSWWWWWSWWSSSS.
SSSSSSSSSSSSSSSSSSSSSSSSSS.
.HWKKKKKKKKKKKKKKKKWWWSS...
.HWKKKKKKKKKKKKKKKKWSWSS...
.HWKKKKKKKKKKKKKKKKWWWSS...
.HWKKKKKKKKKKKKKKKKWWWSS...
.HWKKKKKKKKKKKKKKKKWSWSS...
.HWKKKKKKKKKKKKKKKWWWWSS...
HHHHHHHHHHHHHHHHHWWWWWSSS..
SWSSWSSWSSWSSWSSSSSSSSSS...
.W..W..W..W..W.............`);
const jaw = art(`
..H..H..H..H.........
HHWHHWHHWHHWHHHHHHS..
HWWWWWWWWWWWWWWWWWSS.
HWSWWWWSWWWWSWWWWSSS.
.SSSSSSSSSSSSSSSSSS..`);
const eyes = art(`
F........F
FFF....FFF
.FYF..FYF.`);
const wink = art(`
F........F
.FF....FF.
F........F`);
const throat = art(`
KKKKKKKKKKKKKKKKKK
KKKKKKKKKKKKKKKKKK
KKRRRRRRRRRRRRKKKK
KRRFFFFFFFFFRRRKKK
KRFFFFFFFFFFFRRKKK`);
const horn = art(`
.....HHHHS
......WWS.
......WWS.
.HHHHWWWS.
HWWWWWWS..
HWWSSSS...
HWS.......
HWS.......`);
const barrel = art(`
...HHHHHHHHHHHHHHHHHHHHHH.....
.HHWWWWWWWWWWWWWWWWWWWWWWSSS..
HWWWWWWWWWWWWWWWWWWWWWWWWWSSS.
SSSSSSSSSSSSSSSSSSSSSSSSSSSSS.
HWSWWWWWWWWWWWWWWWWWWWWSWWSSS.
HWWWWWWWWWWWWWWWWWWWWWWWWWSSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWSSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWSSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWSSSS
HWWWWWWWWWWWWWWWWWWWWWWWWSSSSS
HWSWWWWWWWWWWWWWWWWWWWWSWSSSS.
SSSSSSSSSSSSSSSSSSSSSSSSSSSSS.
HWWWWWWWWWWWWWWWWWWWWWWWWSSSS.
.SWWWWWWWWWWWWWWWWWWWWWWSSSS..
...SSSSSSSSSSSSSSSSSSSSSSS....`);
const dial = art(`
.SSSSS.
SKKKKKS
SKKKRKS
SKKRKKS
SKKKKKS
.SSSSS.`);
const plate = art(`
AAAAAAAAAB
AWAAAAAWAB
AAAAAAAAAB
AAAAAAAAAB
AAAAAAAAAB
AWAAAAAWBB
BBBBBBBBBB`);
const leg = art(`
.HWWWSS..
.HWWWSS..
HHHHHHHS.
.HWWWSS..
.HWWWSS..
HWWWWWWSS
SSSSSSSSS`);
const arm = art(`
......HHHHHHHH
....HHWWWWWWWW
...HWWWSSSSSSS
...HWWS.......
...HWWS.......
..HHHHHHS.....
..WS.WS.WS....
.HW..WS..WS...
.W...W....S...`);
const sheet = art(`
...............H
............HHHW
.........HHHWWWS
......HHHWWSBBS.
...HHHWWSBBSBBS.
.HHWWSBBBSBBBS..
HWWSBBBBSBBBBSS.
HWSBBBBSBBBBS.S.
WSBBBSSBBBSS....
SBBSSBBBSS.S....
SSSBBBSS........
WSBSSS.S........
SS..S...........`);
const tap = art(`
..........HHHH
...........WS.
..........HWWS
HHHHHHHHHHWWWS
WWWWWHSWWWWWSS
SSSSSWSSSSSSS.`);
const puff = art(`
..SS.....
.SWWS..S.
.SWWWSSWS
..SSSWWS.`);
const last = art(`
........HS...........
.......HWS..HS.......
....HHHHWWSHWS.......
..HHWWWWWWWWS........
.HWWWKKKWWWSS........
HKWWWKFKWWWSS...H....
HWWWWKKKWWWSS..HWB...
.KKKKKWWWWSS..HWBB...
..SWWWWWWSS..HWBBB...
....HWWWWWSSHWWSB..S.
....WBBWWWWWWWSS..HS.
....WWWWWWWWWWSS.WS..
....WBBWWWWWWSSWWS...
....WWS.WWWSSSSS.....
....WKW.WKWSS........`);
const nap = art(`
WWW
WWW
KKK`);
const scrap = art(`
...............HHHH.....................
......HHHS....HWWWWS......HHHHHHHS......
.....HWWWWS..HWWSSWWS...HHWWWWWWWSS.....
..HHHHWWSWWSHWWS..SWWSHHWWSWWWWSWWSSHHS.
HHWWWWWWWWWSWWWWSSWWWWSWWWWWWWWWWSSSWWSS
SSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS`);

type Part = Parameters<typeof lay>[2];
type Tower = { head?: [number, number]; open?: number; look?: Rows; reach?: Rows; up?: number; bare?: number };
const tower = ({ head: [hx, hy] = [0, 0], open = 0, look = eyes, reach = arm, up = 0, bare = 0 }: Tower): Rows => rimmed(54, 48,
  [sheet, 37, 15 + up], [tap, 38, 38], [leg, 13, 41], [leg, 28, 41], [barrel, 10, 27 + up], [dial, 28, 32 + up], ...(bare ? [] : [[plate, 14, 32 + up, 1] as Part]),
  [reach, 0, (reach === arm ? 30 : 23) + up, 1], [horn, 12 + hx, 2 + hy], [horn, 24 + hx, 1 + hy], ...(open ? [[throat, 9 + hx, 22 + hy] as Part] : []), [jaw, 9 + hx, 23 + hy + open, 1], [box, 7 + hx, 8 + hy], [look, 12 + hx, 15 + hy]);
const clatter: Foe = {
  frames: [
    tower({}), tower({ head: [0, 1], up: 1 }),
    lay(54, 48, [tower({ head: [3, 0], look: wink, bare: 1 }), 0, 0], [turn(plate), 1, 8]), tower({ head: [1, 2], look: wink, up: 1, bare: 1 }),
    tower({ head: [4, -1], reach: flipY(arm), bare: 0 }), tower({ head: [-4, 2], open: 4, up: 1 }),
    lay(54, 48, [lean(tower({ head: [2, 6], look: wink, up: 4, bare: 1 }), 5), -2, 0], [puff, 40, 6]),
    rimmed(54, 48, [barrel, 10, 32], [box, 4, 24], [eyes, 9, 31], [scrap, 8, 42, 1], [puff, 36, 20]),
    rimmed(54, 48, [last, 17, 28], [scrap, 7, 42, 1]),
    rimmed(54, 48, [last, 17, 28], [nap, 22, 32], [scrap, 7, 42, 1], [puff, 12, 24]),
  ],
  idle: [0, 1], hit: [2, 3], attack: [4, 4, 5], fall: [3, 6, 7, 8, 9],
};

// Arc 2: a turnstile with a ticket for a tongue
const face = art(`
..HHHHHHHHHHHHHHHHH..
.HWWWWWWWWWWWWWWWWSS.
HWWWWWWWWWWWWWWWWWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
HWKKKKKKKKKKKKKKKWSSS
.WWWWWWWWWWWWWWWWSSS.
..SSSSSSSSSSSSSSSSS..`);
const awning = art(`
...HHHHHHHHHHHHHHHHHH...
..AAAHHHAAAHHHAAAHHHBB..
.AAAAHHHAAAHHHAAAHHHBBB.
.AAAHHHHAAAHHHAAAHHHHBBB
..A..HH..A..HH..A..HH.B.`);
const lamp = art(`
..FF..
.FYFF.
.FFFR.
HHHHHS`);
const post = art(`
.HHHHHHHHHHHHSS.
HWWWWWWWWWWWWSSS
HWKKKKKKKKWWWSSS
HWWWWWWWWWWWWSSS
HWWWWWWWWWWWWSSS
HWWWWWWWWWWWWSSS
HWWWWWWWWWWBWSSS
HWWWWWWWWWWBWSSS
HWWWWWWWWWWWWSSS
HWSWWWWWWWWSWSSS
SSSSSSSSSSSSSSSS`);
const blade = art(`
.HHH.........
HWWWS........
HWWWWHH......
.SSWWWWHH....
...SSWWWWHH..
.....SSWWWWHH
.......SSWWWW
.........SSWW`);
const flat = art(`
.HHH..........
HWWWHHHHHHHHHH
HWWWWWWWWWWWWW
HWWWSSSSSSSSSS
.SSS..........`);
const foot = art(`
.HWWS..
..HWS..
..HWS..
..HWS..
.HWWWS.
HWWWWSS
SSSSSSS`);
const ticket = art(`
HHHHH
HSSSH
HHHHH
HSSHH
H.H.H`);
const digit: Record<string, Rows> = { 0: art("FFF\nF.F\nF.F\nF.F\nFFF"), 7: art("FFF\n..F\n..F\n..F\n..F"), 8: art("FFF\nF.F\nFFF\nF.F\nFFF"), 9: art("FFF\nF.F\nFFF\n..F\nFFF"), x: art("F.F\nF.F\n.F.\nF.F\nF.F"), "-": ["...", "...", "...", "RRR"] };

type Gate = { say?: string; dx?: number; dy?: number; paper?: number; spin?: "cross" | "plus" | "down"; sit?: number };
const gate = ({ say = "899", dx = 0, dy = 0, paper = 2, spin = "cross", sit = 0 }: Gate): Rows => {
  const x = 15 + dx, y = 28 + dy + (sit ? 7 : 0);
  const low: Part[] = [[flipY(blade), x - 11, y + 1], [flipX(flipY(blade)), x + 14, y + 1]];
  const bars: Part[] = spin === "down" ? low : spin === "plus" ? [[flat, x - 13, y - 1], [flipX(flat), x + 15, y - 1]] : [...low, [blade, x - 11, y - 8], [flipX(blade), x + 14, y - 8]];
  return rimmed(46, 46, ...bars, ...(sit ? [] : [[foot, x, 39], [foot, x + 9, 39]] as Part[]), [post, x, y, 1], ...(sit ? [[foot.slice(4), x - 4, 43, 1], [foot.slice(4), x + 7, 43, 1]] as Part[] : []), [face, x - 3, y - 11, 1], [awning, x - 5, y - 13], [lamp, x + 5, y - 17],
    ...[...say].map((c, i): Part => [digit[c], x + 1 + i * 4, y - 7]), [ticket.slice(-paper), x + 3, y + 3, 1]);
};
const turnstile: Foe = {
  frames: [
    gate({}), gate({ dy: 1, paper: 4 }), gate({ say: "898", paper: 5 }),
    gate({ say: "xxx", dx: 2, dy: 1 }), gate({ say: "888", dx: 1, paper: 5 }),
    gate({ say: "899", spin: "plus" }), gate({ say: "899", dx: -2, paper: 5 }),
    gate({ say: "900", dy: 1, spin: "down", paper: 5 }), gate({ say: "900", sit: 1, spin: "down", paper: 5 }), gate({ say: "---", sit: 1, spin: "down", paper: 5 }),
  ],
  idle: [0, 1, 2, 1], hit: [3, 4], attack: [5, 6, 5, 6], fall: [3, 7, 7, 8, 9],
};

// Arc 3: a very tall, very thin dragon with mirrors for scales
const bead = art(`
.HWS.
HWAWS
HWWSS
.SSS.`);
const beak = art(`
................HHHH
.............HHHWWS.
...........HHWWWSS..
......HHHHHWWSSHHHH.
....HHWWWWWWWSHWWS..
..HHWWWKKKKWWWSSS...
HHWWWWWKYFKWWWSSAA..
HKWWWWWWKKWWWSSAB..
KKKKKKKKKKWWSSSB...
.HWHWWWWWWSSS......
...SSSSSSS.........`);
const shut = art(`
WWWW
KWWK
WKKW`);
const ouch = art(`
KWWW
WKKW
KWWW`);
const breast = art(`
......HHHHHHH...........
....HHWWWWWWWWSS........
...HWWWWWWWWWWWWSSS.....
..HWAWWAWWAWWWWWWWWSSS..
..HAHAAHAAHAWWWWWWWWSSSS
..HWAWWAWWAWWWWWWWWSSSS.
...HWWAHAWWWWWWWWSSSS...
....SWWAWWWWWWSSSS......
......SSSSSSSSS.........`);
const raised = art(`
....H...............
....HH..............
....HWHH............
...HWWSWHH..........
...HWSBSBWHH........
...HWSBBSBBWHHH.....
..HWWSBBBSBBBBWWHH..
..HWSBBBBBSBBBBBAWWH
..HWSBBBBBBSBBBA....
.HWWSBBBBBBBSBBA....
.HWSBBBBBBBBBSBSA...
.HWSBBBBBAAABBSA....
HWWSBBBAA...AABS....
HWSBBBA........AS...
HWSBBA..............
HWSBA...............
.HWA................`);
const spike = art(`
H..
WH.
WS.`);
const folded = art(`
..HHHHHH..........
.HWWWWWWHHHHH.....
HWSSSSSWWWWWWHHH..
WSBBBBBSSSSSSWWWHH
WSBBSBBBBBSBBBBSSW
.SABBSBBBBBSBBBA..
..AABBSBBBBSBAA...
....AAABBBBAA.....
.......AAAA.......`);
const shins = art(`
.WS......WS.
.WS......WS.
..WS......WS
..WS......WS
..WS......WS
.WS......WS.
HWWS...HWWS.
W.W.S..W.W.S`);
const mirror = art(`
........SSSS..
.......SEHEES.
......SEHEEEAS
......SHEEEAAS
......SEEEAAAS
......SEEAAAES
.......SAAAES.
........SSSS..
.........HS...
.........HWS..
.........HWS..
........HWWS..
......HHWWS...
..HHHHWWWS....
HWWWWWWSS.....
.SSSSSS.......`);

/** A neck bent twice, from the shoulders to the head: a bead every two pixels, the lower ones on top, a spike on every third. */
function neck(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, y0: number): Part[] {
  const out: Part[] = []; let px = 99, py = 99, n = 0;
  for (let i = 0; i <= 60; i++) {
    const t = i / 60, u = 1 - t, at = (a: number, b: number, c: number, d: number) => Math.round(u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d);
    const x = at(18, x1, x2, x3), y = at(y0, y1, y2, y3);
    if (Math.abs(x - px) + Math.abs(y - py) < 3) continue;
    out.unshift(...(n++ % 3 === 1 ? [[spike, x + 5, y] as Part] : []), [bead, x, y]); px = x; py = y;
  }
  return out;
}
type Tall = { head: [number, number]; bend: [number, number, number, number]; look?: Rows; sit?: number };
const tall = ({ head: [hx, hy], bend, look, sit = 0 }: Tall): Rows => rimmed(54, 48,
  [mirror, 39, 22 + sit], ...(sit ? [] : [[raised, 24, 17], [shins, 20, 40]] as Part[]), [breast, 15, 32 + sit], ...(sit ? [[folded, 24, 31 + sit, 1] as Part] : []), ...neck(...bend, hx + 9, hy + 5, 33 + sit), [beak, hx, hy, 1], ...(look ? [[look, hx + 7, hy + 5] as Part] : []));
const overtop: Foe = {
  frames: [
    tall({ head: [5, 9], bend: [6, 26, 28, 24] }), tall({ head: [5, 6], bend: [6, 26, 28, 22] }), tall({ head: [6, 3], bend: [8, 26, 26, 18] }),
    tall({ head: [10, 11], bend: [6, 28, 32, 24], look: ouch }), tall({ head: [8, 14], bend: [4, 30, 32, 26], look: ouch }),
    tall({ head: [9, 0], bend: [10, 24, 26, 14] }), tall({ head: [0, 24], bend: [24, 0, 4, 2] }),
    tall({ head: [5, 20], bend: [8, 30, 22, 30] }), tall({ head: [4, 28], bend: [10, 36, 22, 36], sit: 7, look: shut }), tall({ head: [12, 29], bend: [2, 40, 8, 26], sit: 7, look: shut }),
  ],
  idle: [0, 1, 2, 1], hit: [3, 4], attack: [5, 5, 6, 6], fall: [4, 7, 8, 9],
};

const rects: Backdrop["rects"] = [];
const put = (ink: Backdrop["rects"][number]["ink"], ...boxes: [x: number, y: number, w: number, h: number][]) => { for (const [x, y, w, h] of boxes) rects.push({ ink, x, y, w, h }); };
// A wing the size of a hill, then the ridges of a back, then the crooked houses built between them
put("farther", ...[[0, 4, 30], [5, 7, 20], [10, 10, 16], [15, 13, 22], [20, 17, 13], [25, 21, 9], [30, 24, 13], [35, 28, 6], [40, 31, 5]].map(([x, y, h]): [number, number, number, number] => [x, y, 5, h]));
put("farther", [2, 6, 1, 28], [17, 15, 1, 20], [32, 26, 1, 11]);
for (const [x, h] of [[46, 28], [64, 24], [81, 19]]) put("farther", [x, 56 - h / 2, 15, h / 2], [x + 4, 56 - h * 0.75, 10, h / 4], [x + 8, 56 - h, 5, h / 4], [x + 11, 53 - h, 2, 3]);
put("far", [3, 44, 12, 12], [1, 42, 16, 2], [4, 40, 10, 2], [11, 35, 2, 5], [22, 38, 9, 18], [20, 36, 12, 2], [23, 33, 6, 3], [37, 46, 14, 10], [35, 44, 17, 2], [38, 42, 11, 2], [46, 38, 2, 4], [58, 41, 10, 15], [56, 39, 13, 2], [60, 37, 6, 2], [75, 45, 13, 11], [73, 43, 16, 2], [77, 38, 2, 5]);
put("line", [30, 36, 5, 1], [35, 37, 5, 1], [40, 38, 8, 1], [48, 37, 5, 1], [53, 36, 5, 1], [36, 38, 2, 3], [35, 41, 3, 1], [42, 39, 2, 3], [41, 42, 3, 1], [49, 38, 2, 3], [48, 41, 3, 1], [25, 42, 2, 2], [62, 45, 2, 2], [6, 48, 2, 2]);
put("lit", [25, 48, 2, 2], [80, 48, 2, 2]);
rects.push({ ink: "lit", x: 92, y: 32, w: 1, h: 1, blink: 1 });

export const burden: StoryArt = { backdrop: { rects }, foes: { clatter, turnstile, overtop } };
