import { type Rows, type StoryArt, art, flipX, lay, rimmed } from "../compose";

/** Trades inks: `ink(rows, "YF", "RK")` turns Y into R and F into K. */
const ink = (rows: Rows, from: string, to: string): Rows => rows.map((r) => [...r].map((c) => to[from.indexOf(c)] ?? c).join(""));

type Bit = [rows: Rows, x: number, y: number, rim?: 1];
const when = (yes: unknown, ...bits: Bit[]) => (yes ? bits : []);

const zed = art(`
AAAA
..A.
.A..
AAAA`);
const wheel = art(`
..SSSS..
.SSSSSS.
SSKWWKSS
SSWHHWSS
SSWHWWSS
SSKWWKSS
.SSSSSS.
..SSSS..`);

// Idle: half dragon, half bus.
const bus = art(`
..............HHHHHHHHHHHS
....HHHHHHHHHHWWWWWWWWWWSSS
...HWWWWWWWWWWWWWWWWWWWWWWSHS
..HWWWWWWWWWWWWWWWWWWWWWWWWSSS
.HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB
HWWWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HSSSSSSSSSSSSSSSSSSSSSSSSSSSSSSS
HSSSSSKKKKSSSSSSSSSSSSSKKKKSSSSS
HSSSKKKKKKKKSSSSSSSSSKKKKKKKKSSS`);
const bellows = art(`
S
WKSS
WKSWKSS
WKSWKSWKSHK
WKSWKSWKSWKS
WKSWKSWKSWKSS
WKSWKSWKSWKSWK
WKSWKSWKSWKSWKS
WKSWKSWKSWKSWKS
WKSWKSWKSWKSWKS
WKSWKSWKSWKSWKS
WKSWKSWKSWKSWKS
WKSWKSWKSWKSWKS
SKSWKSWKSWKSWK
.KSWKSWKSWKSS
...HKSWKSWKS
.....SSKSSK`);
const busHead = art(`
........................HS
.......................HS
......................HWS.....HS
.....................HWS.....HWS
....................HWWS....HWS
...................HWWS....HWWS
..................HWWWS...HWWS
.................HWWWS...HWWS
...............HHWWWS..HHWWWS
..........HHHHHHHHHHSHHWWWWS
.........HWKKKKKKKKKKSWWWWS
.........HWKFKFFKFFFKSSWSS
........HWWKKKKKKKKKKSSS
........HWWWWWWWWWWWWSSS
........HWWWWWWWWWWWWSSS
.......HWWWWWWWWWWWWWSSS.HHHS
.......HWWWWWWWWWWWWWSSSHWWS
..HHHHHWWWWWWWWWWWWWWSSSWWWS
.HWWWWWWWWWWWWWWWWWWWSSSWWS
HWWWWWWWWWWWWWWWWWWWWSSSWWS
HWKKWWWWWWWWWWWWWWWWWWSSSWWS
HWWWWWWWWWWWWWWWWWWWWWSSSWWSS
HWWWWWWWWWWWWWWWWWWWWWSSSSS
HWWWWWWWWWWWWWWWWWWWWWSSS
.HSSSSSSSSSSSSSSSSSSSSSSS
.HSSSSSSSSSSSSSSSSSSSSSSS
.HSSSSSSSSSSSSSSSSSSSSSSS`);
const busJaw = art(`
HHHHKHHHHKHHHHKHHHHKS
HWWWKWWWWKWWWWKWWWWKS
HWWWKWWWWKWWWWKWWWWKS
HWWWKWWWWKWWWWKWWWSK
HSSSKSSSSKSSSSKSSSS
.HSSSSSSSSSSSSSSSS`);
const busTail = art(`
......FF
.....FYYR
.....FFRR
.....HRR
....HSS
....HSS
....HSS
...HWSS
...HWSS
...HWSS
....HWSS
....HWWSS
.....HWSS
.....HWWSS
......HWSS
......HWWSS
......HWWSS
......HWWSS
......HWWSS
......HWWSS
......HWWSS
......HWWSS
......HWWSS
.....HWWWSS
.....HWWWSS
....HWWWWSS
..HHWWWWWSS
.HWWWWWWSS
HWWWWWWWSS
HWWWWWWWSS
HWWWWWWSS
HWWWWWWSS
HWWWWWSS
HSSSSSSS
.HSSSSS`);
const busWrap = art(`
..............................HHHS
.............................HWWWSS
.............................HWWWSS
.............................HWWWSS
.............................HWWWSS
............................HWWWWSS
...........................HWWWWWSS
..................HHHHHHHHHWWWWWWSS
.RR......HHHHHHHHHWWWWWWWWWWWWWWSS
RRRSHHHHHWWWWWWWWWWWWWWWWWWWWWWWSS
RRSSSSSSSWWWWWWWWWWWWWWWWWWWWWSSS
.SSHSSSSSSSSSSSSSSSSSSSSSSSSSSSS
.........HSSSSSSSSSSSSSSSSSSSS`);
const batWing = art(`
HHH
HHHHHHHHH
HHSBBBBHHHH
.HSSBBBBBBHH
.HHSSBBBBBBHHH
.HHSSSBBBBBBBHH
.HHSBSSBBBBBBBHH
.HHSSBSSBBBBBBBHHH
..HBSBBSSBBBBBBBBHH
..HHSBBBSSBBBBBBBBHH
..HHSSBBBSSBBBBB
..HHBSBBBBSSBBB
..HHBSBBBBBSSBB
...HBSSBBB..SBB
...HHBSBB....B
...HHBSSB
...HH.BB`);
const paw = art(`
......HWWS
......HWWS
.....HWWWS
...HWWWWWS
.HHWWWWWSS
HWWWWWWWSS
WKWWKWWSSS`);
const pane = art(`
.YYYY
YYYYY
YYYYF
YYYFF
YYFFF
FFFFF
FFFFR
FFFR`);
const rider = art(`
.SS
.SS
SSSS
SSSS`);
const glow = art(`
KKKKKKKKKKKKKKKKKKK
KFFYYFFYYFFYYFFYFKK
KYYYYYYYYYYYYYYYFFK
KFFYYFFYYFFYYFFYFKK`);
const lamp = {
  sly: art(`
KKKKKKK
KYYKKFK
KYYKKFK
KYYFFFK
.KYFFK.
..KKK..`),
  wide: art(`
..KKK..
.KYYYK.
KYYKKFK
KYYKKFK
KYYFFFK
.KYFK..
..KK...`),
  ouch: art(`
KK.....
..KKK..
....KKK
..KKK..
KK.....`),
  dim: art(`
.......
KKKKKKK
KRRRRRK
.KKKKK.`),
  shut: art(`
.......
.......
K.....K
.KKKKK.`),
};
type Bus = { head?: [number, number]; jaw?: number; eye?: keyof typeof lamp; low?: number; wing?: number; tail?: [number, number]; lit?: string; more?: Bit[] };
const idle = ({ head: [hx, hy] = [0, 0], jaw = 0, eye = "sly", low = 0, wing = 0, tail = [0, 0], lit = "YFR", more = [] }: Bus) => rimmed(60, 44,
  [batWing, 34, 1 + low + wing], ...when(low < 4, [busTail, 47 + tail[0], 2 + tail[1] + low]),
  [bellows, 20, 16 + ((hy + low) >> 1)], [bus.slice(0, 24 - low), 25, 14 + low], [wheel, 29, 36], [wheel, 46, 36], [paw, 19, 37],
  ...[29, 36, 43, 50].flatMap((x, i): Bit[] => [[ink(pane, "YFR", lit), x, 19 + low], ...when(i % 2, [rider, x, 23 + low])]),
  ...when(low > 3, [busWrap, 25, 31, 1]),
  ...when(jaw, [glow.slice(0, jaw), 3 + hx, 28 + hy]), [busJaw, 2 + hx, 28 + hy + jaw, 1], [busHead, hx, 1 + hy, 1], [lamp[eye], 8 + hx, 16 + hy], ...more);

// Restock: a forklift that means well.
const truck = art(`
..HHHHHHHHHHHHHHHHHHHHHHHS
.HWKKKKKKKKKKKKWWWWWWWWWSSS
HWKKKKKKKKKKKKKKWWWWWWWWWSSS
HKKKKKKKKKKKKKKKKWWWWWWWWWSSS
HKKKKKKKKKKKKKKKKWWWWWWWWWWSSS
HKKKKKKKKKKKKKKKKWWWWWWWWWWSSS
HKKKKKKKKKKKKKKKKWWWWWWWWWWSSS
HWKKKKKKKKKKKKKKWWWWWWWWWWWSSS
HWWKKKKKKKKKKKKWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS
AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA
HSSSSSSSSSSSSSSSSSSSSSSSSSSSSS
HSSSSSSSSSSSSSSSSSSSSSSSSSSSSS`);
const cab = art(`
.HHHHHHHHHHHHHHHHHHHHHHHHS
HWWWWWWWWWWWWWWWWWWWWWWWWWS
.HSSSSSSSSSSSSSSSSSSSSSSSS
...HS..................SS
...HS...................SS
...HS...................SS
...HS.............SSS...SS
...HS.............SSS...SS
...HS.............SSS....SS
...HS.............SSS....SS
...HS.............SSS....SS
...HS.......SSSSSSSSS....SS
...HS.......SSSSSSSSS.....SS
...HS.....................SS
..........................SS`);
const mast = ["WWWWWW", "WWWWWW", ".HW", ".HW", ...Array<string>(28).fill(".HWKSS")];
const forks = art(`
..................WW
..................WW
..................WW
..................WW
................SSSSSSSSS
................SSSSSSSSS
..................WW
..................WW
..................WW
..HHHHHHHHHHHHHHHHHH
HHWWWWWWWWWWWWWWWWWW
..................WW
.....SSSSSSSSSSSSSSSSSS
...SSSSSSSSSSSSSSSSSSSS`);
const crate = (w: number, h: number) => lay(w, h, [Array<string>(h).fill(`H${"W".repeat(w - 3)}SS`), 0, 0], [["H".repeat(w - 1)], 0, 0], [["S".repeat(w)], 0, h - 1], [["AA", "AA"], (w >> 1) - 1, 0], [["KKK"], 1, h - 2]);
const [big, mid, small] = [crate(18, 7), crate(13, 6), crate(10, 5)];
const look = {
  on: art(`
.EE....EE.
EHEE..EHEE
EEEE..EEEE
.EE....EE.`),
  up: art(`
EHEE..EHEE
EEEE..EEEE

..E....E
...EEEE`),
  ouch: art(`
EE......EE
..EE..EE..
..EE..EE..
EE......EE`),
  glad: art(`
.EE....EE
E..E..E..E

..E....E
...EEEE`),
};
type Lift = { eyes?: keyof typeof look; dy?: number; fork?: [number, number]; gift?: Rows; tower?: Bit[] };
const restock = ({ eyes = "on", dy = 0, fork: [fx, fy] = [0, 0], gift = small, tower = [[big, 31, 11], [mid, 34, 5], [small, 35, 0]] }: Lift) => rimmed(60, 48,
  [mast, 21, 14], [cab, 27, 18 + dy], [truck, 27, 30 + dy], [wheel, 29, 40, 1], [wheel, 46, 40, 1], [look[eyes], 31, 33 + dy], [forks, 1 + fx, 30 + fy, 1],
  [gift, 8 + fx, 34 + fy, 1], ...tower.map(([r, x, y]): Bit => [r, x, y + dy, 1]));

// Highlight: always on its good side.
const fan = art(`
.HHHHHHHH
HHBBBBBBS......H
HBBBBBBBS.....HBHH
HBBBBBBBS.....HBBBHHH
HBBBBBBBS....HHBBBBBBHH
HBBBBBBBS....HBBBBBBBBS
HBBBBBBBS....HBBBBBBBS
HFFFFFFFFS..HBBBBBBBBS
.HFFFFFFFS..HFFBBBBBSS
.HFFYYFFFS.HFFFFFFBBS
.HFFYYYFFS.HFFFFFFFFS
.HFYYYYYFS.HFFYYFFFS......HH
.HFYYYYYFSHFFYYYYFFS....HHBH
.HFYYYYYFSHFYYYYYFS....HHBBBH
.HFYYYYYFSFFYYYYYFS...HBBBBBBH
.HFFYYYYFSFYYYYYFFS.HHFBBBBBBHH
..HFYYYYFRSYYYYYFS.HHFFFBBBBBBH
..HRYYYYRRSYYYYYFSHFFFFFFBBBBBBH
..HRRYYRRRSYYYYFSHFFYYYFFFBBBBS
..HRRRRRRRSYYYRRSFFYYYYYFFBBSS
..HRRRRRRRSRRRRRSYYYYYYYFFFSS
..HRRRRRRRSRRRRSRYYYYYYFFFS
..HRRRRRRRSRRRRSYYYYYYYFSS
..HHHHHSSSSRRRSRYYYYYFFSS
.........HSRRRSRRYYYFFSS
...........SSSSRRRRRFS
.............HRRRRRSS
.............SSRRRSS
..............SRRS
...............SS`);
const pose = art(`
.....................................HHHHH
.....................................HFYFS
.....................................HFYFS
.....................................HRFRS
.....................................HBBBS
.....................................SSSSS
.......................................HWS
.......................................HWS
........................................HS
........HHHHS...........................HS
......HHWWWWWHHS........................HWS
......HWWWWWWWWWHHHHS...................HWS
.....HWWWWWWWWWWWWWWWHHHHS.............HWWS
.....HWWWWWWWKKKKKKKKKKKKWHHS..........HWWS
.....HWWWWWWWKRFFYKRFYYFKWWWSS........HWWS
.....HWWWWWWWKFFYYKFFYYFKWWWSSS......HWWWS
....HHHSWWWWWKKKKKKKKKKKKWWWSSWHHS.HHWWWS
...HWWHSSSSSSSSSSSSSWWWWWWWWSSWWWWHWWWWWS
.HHWWSSSHSSSSSSSSSSSSSSWWWWWSSWWWWWWWWWS
.HWWS....HWWS.......HSSSSSSSSSSWWWWWWWS
HWWS.....HWWS..........HSSSSSWSSSWSSSS
.HS......HWWS............HWWWWSSSSS
.HWS......HWS.............HWWWSSSSSS
..HWS.....HS...............HWWSSSSSS
..HWS.....HS..............HWWWSSSSSS
.HWWS.....HS..............HWWSSSSSSS
.HSS......HS.............HWWS..SSSSS
..........HS.............HWS....SSSS
.........HWS.............HS.....SSSS
.........HWS.............HS.....SSSS
.........HS..............HS.....SSS
........HWS............HHWS....SSSS
........HSS............HSSS....SS`);
const neck = art(`
.HHHS
.HWSS
.HWWSS
.HWWWSS
..HWWSS
..HWWSS
...KFKS
..HKYKS
..HKKKS
.HWWWSS
.HWWWSS
.KFKSS
HKYKSS
HKKKSS
HWWWSS
HWWWWSS
HWKFFKSS
.HKYYKWWHS
.HKKKKWWWSS
..HWWWWWWWSS
...HWWWWWWWSS
...HSWWWWWWSS
....HSWWWWWSS
.....HSWWWWSS
......HSSSSS
.......HSSS`);
const neckLow = art(`
..HHHHS
.HWWWWWHHHHS
HWWWWWWWWWWWHS
HSWWWWWWKFFKWSS
.HSSSSSSKYYKWWWHS
..HSSSSSKKKKWWWWSS
........HSWWWWWWWSS
..........HWWWWWWWSS
..........HSWWWWWWSS
...........HSWWWWWSS
............HSWWWWSS
.............HSSSSS
..............HSSS`);
const poseHead = art(`
....................HS
.................HHHSSHHHS
...............HHWWS
..........HHSHHWWWWWHHHS
........HHWWWHHSWWWWSSSSHS
.......HWWWWWWWSSWSS....HSHS
.....HHWWWWWWWWSSS
....HWWWWWWWWWWWSS
...HWWWWWWWWWWWWSS
..KKWWWWWWWWWWWSS
.HWWWWWWKWWWWWSS
HKKKKKKKSSSSSSSS
.HSSSSSSSSSSSSS`);
const front = art(`
......HS................HS
......HS................HS
.....HWS................HWS
.....HWWS..............HWWS
......HWWS............HWWS
......HWWWHS........HHWWWS
.......HWWWWHHHHHHHSWWWWS
........HWHHWWWWWWWWHSWS
HHS......HWWWWWWWWWWWSS
.HWHHHHSHWWWWWWWWWWWWWSS
..HWWWWSHWWWWWWWWWWWWWSS
..HWWWWHWWWWWWWWWWWWWWWSSA
.HWWWWWWHWWWWWWWWWWWWWSS.AAA
HSSSWWWWHWWWWWWWWWWWWWSSRR.AAA
....HWWWSHWWWWWWWWWWWSS..RRR.AA
....HSSS.HWWWWWWWWWWWSS....RRAA
....S....HWWWWWWWWWWWSSB....RRR
.........HWWWWWWWWWWWSSB.....ARR
.........HSWWWWWWWWWWSSBB....AARR
..........HSSWWWWWWSSS..B....AA.RR
...........HSSSSSSSSS...BB...A..RR
.............HSSSSS.....BB..AA.RR
.............HWWWSS....BB...AARRR
.............HKFKSS...BBB..AARRR
.............HKYKSS...BB...ARR
.............HKKKSS..BB...ARR
.............HKFKSS..BB...RR
............HWKYKWSS..BB.ARR
...........HWWKKKWWSS..BBA.R
..........HWWWWWWWWWSS.BBB.RR
..........HWWWWWWWWWSSAA.B..RR
.........HWWWWWWWWWWWSA...FF.RR
.........HWWWWWWWWWWWSS.......RR
.........HWWWWWWWWWWWSS........FF
.........HWWHSWWWWHSWSS
.........HWHWWSWWHWWSSS
.........HWHWWSWWHWWSSS...............HS
.........HWHWWSWWHWWSSS...............HS
......HHHHWHWWSWWHWWSSSHHS............HS
.....HWWWWHHWWSWWHWWSSWWWSS...........HWS
.....HWWWWHHWWSWWHWWSSWWWSS...........HWS
....HWWWWWHWWSWWWWHWWSWWWWSS.........HWWS
....HWWWWWHWWSSSSSHWWSWWWWSSHS....HHHWWWS
....HWWWWWHWWSHSSSHWWSWWWWSSWWHHHHWWWWWS
....HWWWWWHWWS....HWWSWWWWSSWWWWWWWWWSS
.....HWWWWHWWS....HWWSWWWSSWWWWWWWWSS
.....HSSSSHWWS....HWWSSSSSSSSSSSSSS
......HSSSSHS......HSHSSSS`);
const wink = { cool: art(`
KKKKK
.FFK.`), shut: art(`
K...K
.KKK.`), ouch: art(`
KK...
..KKK
KK...`) };
const star = art(`
..Y
..Y
YYHYY
..Y
..Y`);
type Pose = { head?: [number, number]; eye?: keyof typeof wink; low?: 1; fanBy?: [number, number]; light?: string; flash?: Bit[] };
const highlight = ({ head: [hx, hy] = [0, 0], eye = "cool", low, fanBy = [0, 0], light = "YFRB", flash = [] }: Pose) => rimmed(60, 48,
  [ink(fan, "YFRB", light), 25 + fanBy[0], 3 + fanBy[1]], [ink(pose, "YFRB", light), 14, 15, 1],
  low ? [neckLow, 9, 19] : [ink(neck, "YF", light), 15, 6], [poseHead, 3 + hx, hy, 1], [wink[eye], 11 + hx, 6 + hy], ...flash);
const smile = [art(`
.KKK.....KKK
KFYKK...KYFKK
KFFKK...KFFKK
.KKK.....KKK

....K...K

.RR.......RR
.....KKK`), art(`

.KKK.....KKK
K...K...K...K




.RRK.....KRR
....K...K
.....KKK`)];
const facing = (n: 0 | 1) => rimmed(60, 48, [ink(flipX(fan), "YFRB", n ? "BBSS" : "FRSS"), 2, 12 + n], [front, 14, 0, 1], [smile[n], 24, 9]);

/** x, y, w, h */
type Box = [number, number, number, number];
const paint = (ink: "far" | "farther" | "line" | "lit", boxes: Box[], blink?: 1) => boxes.map(([x, y, w, h]) => ({ ink, x, y, w, h, ...(blink && { blink }) }));
/** A dead bus, parked for good. */
const parked = (x: number, y: number) => [...paint("far", [[x, y, 28, 12], [x + 1, y - 1, 26, 1], [x + 3, y + 12, 5, 2], [x + 20, y + 12, 5, 2]]), ...paint("line", [[x + 2, y + 2, 5, 4], [x + 9, y + 2, 5, 4], [x + 16, y + 2, 5, 4], [x + 23, y + 2, 3, 8]])];
const rects = [
  ...paint("farther", [[0, 26, 12, 30], [3, 22, 6, 4], [12, 31, 8, 25], [20, 15, 11, 41], [22, 11, 6, 4], [45, 20, 9, 36], [54, 26, 15, 30], [58, 22, 3, 4], [69, 12, 12, 44], [81, 23, 15, 33], [86, 18, 5, 5]]),
  ...parked(-17, 42), ...parked(14, 42), ...parked(45, 42), ...parked(76, 42),
  ...paint("line", [[37, 11, 1, 45], [33, 11, 9, 7], [90, 9, 1, 47], [84, 9, 6, 1], [84, 10, 3, 1]]),
  ...paint("lit", [[35, 13, 5, 1], [35, 15, 3, 1], [74, 16, 1, 2]]), ...paint("lit", [[24, 19, 3, 2]], 1),
];

export const morning: StoryArt = {
  backdrop: { rects },
  foes: {
    idle: {
      frames: [
        idle({}), idle({ head: [0, 1], tail: [0, 1], lit: "FFR" }), idle({ head: [0, 1], eye: "dim", wing: 1, tail: [-1, 0] }),
        idle({ head: [3, -1], eye: "ouch", wing: -1, jaw: 1 }), idle({ head: [1, 0], eye: "ouch", tail: [-1, 1] }),
        idle({ head: [3, -2], eye: "wide", wing: -2, jaw: 2, lit: "YYF" }), idle({ head: [0, 4], eye: "wide", wing: 1, jaw: 4, lit: "YYY" }),
        idle({ head: [1, 3], eye: "dim", low: 2, wing: 1, lit: "FRR" }), idle({ head: [1, 7], eye: "dim", low: 5, wing: 2, lit: "RRS" }), idle({ head: [1, 9], eye: "shut", low: 6, wing: 3, lit: "KKK", more: [[zed, 4, 14]] }),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6], fall: [4, 7, 8, 9],
    },
    restock: {
      frames: [
        restock({}), restock({ dy: 1, fork: [0, -1], tower: [[big, 31, 11], [mid, 33, 5], [small, 36, 0]] }), restock({ eyes: "up", fork: [0, -2] }),
        restock({ eyes: "ouch", dy: 1, fork: [2, 0], tower: [[big, 33, 11], [mid, 38, 5], [small, 43, 0]] }), restock({ eyes: "ouch", fork: [1, 1], tower: [[big, 30, 11], [mid, 31, 5], [small, 30, 0]] }),
        restock({ eyes: "up", fork: [1, -18] }), restock({ fork: [-1, 2], gift: big }),
        restock({ eyes: "ouch", gift: [], tower: [[big, 27, 10], [mid, 14, 9], [small, 6, 20]] }), restock({ eyes: "on", dy: 1, fork: [0, 3], gift: [], tower: [[big, 2, 34], [mid, 6, 24], [small, 7, 12]] }), restock({ eyes: "glad", dy: 1, fork: [0, 3], gift: [], tower: [[big, 2, 34], [mid, 4, 28], [small, 6, 23]] }),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6], fall: [7, 8, 9],
    },
    highlight: {
      frames: [
        highlight({}), highlight({ head: [0, 1], eye: "shut", fanBy: [0, 1] }), highlight({ light: "YYFA" }),
        highlight({ head: [3, 0], eye: "ouch", light: "FRSS" }), highlight({ head: [1, 1], eye: "ouch" }),
        highlight({ head: [1, -1], eye: "shut", light: "YYYY", flash: [[star, 51, 10]] }), highlight({ head: [-3, 13], low: 1, light: "YYYF" }),
        highlight({ head: [0, 1], eye: "shut", light: "FRSS" }), facing(0), facing(1),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6], fall: [7, 8, 9],
    },
  },
};
