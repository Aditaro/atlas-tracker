import { art, flipX, lay, rimmed, type Rows, type StoryArt } from "../compose";

type At = [x: number, y: number];

// Turnstile: a gate that lies across a doorway. Three bars turn in its mouth.
const G = {
  head: art(`
    .....................HHH.......
    ......................HWWS.....
    .......................HWWS....
    .........HHHHHHHH......HWWS....
    .......HHWWWWWWWWHH..HHWWWS....
    ......HWWWKKKKKWWWWHHWWWWSS....
    .HHH.HWWWKKKKKKKWWWWWWWWSSS..HH
    HWWWHWWWWKKKKKKKWWWWWWWWSSSSSS.
    HWKWWWWWWKKKKKKKWWWWWWWSSSSS...
    HWWWWWWWWKKKKKKKWWWWWWWSSSS....
    HWWWWWWWWWKKKKKWWWWWWWWSSSSS.HH
    SWWWWWWWWWWWWWWWWWWWWWSSSSSSSS.
    .SSSSSSSSSSSSSWWWWWWWWSSSSS....
    ...KKKKKKKKKKKSWWWWWWSSSS......`),
  jaw: art(`
    ...KKKKKKKKKKKKSWWWWWSSSS...
    ...KKKKKKKKKKKKSWWWWWSSSS.HH
    ...KKKKKKKKKKKKSWWWWWSSSSSS.
    ...KKKKKKKKKKKKSWWWWWSSSS...
    ...KKKKKKKKKKKKSWWWWWSSSS...
    ...KKKKKKKKKKKKSWWWWWSSSS...
    ...KKKKKKKKKKKSWWWWWWSSSS...
    ...KKKKKKKKKKSWWWWWWSSSS....
    .HHHHHHHHHHHHHWWWWWWSSSS....
    HWWWWWWWWWWWWWWWWWWSSSS.....
    HWWWWWWWWWWWWWWWWSSSSS......
    .SSSSSSSSSSSSSSSSSSS........`),
  lamp: art(`
    .EEE.
    EHHEE
    EHEEE
    EEEEE
    .EEE.`),
  half: art(`
    .....
    .....
    FFFFF
    FYYFF
    .FFF.`),
  asleep: art(`
    .WWWWW.
    WWWWWWW
    WWWWWWW
    KWWWWWK
    WKWWWKW
    WWKKKWW
    .WWWWW.`),
  ouch: art(`
    EE...
    .EEE.
    ...EE
    .EEE.
    EE...`),
  bars0: art(`
    ......HH......
    ......HS......
    ......HS......
    ......HS......
    .....HHHH.....
    .....HEEH.....
    ....HHEEHH....
    ..HHSHHHHSHH..
    HHSS......SSHH
    SS..........SS`),
  bars1: art(`
    ..........HH..
    .........HHS..
    HH......HHS...
    SHHH....HS....
    ..SSHHHHH.....
    .....HEEH.....
    .....HEEH.....
    .....SHHH.....
    ......SHS.....
    .......HH.....
    .......SHS....
    ........HH....`),
  whirl: art(`
    ....HHHHHA....
    ..AA......HH..
    .A..........H.
    .A....HH....A.
    H....HHHH....A
    H...HHEEHH...A
    H...HHEEHH...H
    A....HHHH....H
    A.....HH.....H
    .H..........A.
    .HH........A..
    ...HAAHHHHA...`),
  body: art(`
    ........HHHHHHHH............
    ....HHHHWWWWWWWWHHH.........
    HHHHWWWWWWWWWWWWWWWHH.......
    WWWWWWWWWWWWWWWWWWWWWS......
    WWWWWWWWWWWWWWWWWWWWWSS.....
    WWWWWWWWWWWWWHHHHHWWWWSS....
    WWWWWWWWWWWHHWWWWWHWWWSSS...
    WWWWWWWWWWHWWWWWWWWSWWSSS...
    WWWWWWWWWWHWWWWWWWWSWSSSSS..
    WWWWWWWWWHWWWWWWWWWSSSSSSS..
    WWWWWWWWWHWWWWWWWWSSSSSSSS..
    SSWWWWWWWSHWWWWWWWSSSSSSSS..
    .SSSSSSSSSSHWWWWWSSSSSSSSS..
    ...KKKKHHHHHWWWWWWSSSSSSS...
    ......HWWWWWWWWWWSSSSSSS....
    ......WKWWKWWWSSSSSSSSS.....`),
  paw: art(`
    ..HHHHHH...
    .HWWWWWWSS.
    HWKWWKWWWSS`),
  spike: art(`
    ...H..
    ..HWS.
    ..HWS.
    .HWWS.
    HWWWSS`),
  wing: art(`
    ...HH...............
    ..HWWHHHHH..........
    .HWSSWWWWWHHHHH.....
    .HWSBBBBBBWWWWWHHHH.
    .HWSAAAAAAAAAAA...HH
    ..HWSBBBBBBBBA......
    ..HWSAAAAAAAA.......
    ...HWSBBBBBA........
    ....HWSAAAA.........
    .....HWSBA..........
    ......HSA...........`),
  tail: art(`
    ........HWS.
    ........HWS.
    ........HWS.
    ........HWS.
    ........HWWS
    ........HWWS
    ........HWWS
    .......HWWSS
    ......HWWWSS
    .....HWWWSS.
    ...HHWWWWSS.
    HHHWWWWWSS..
    WWWWWWWSSS..
    WWWWWSSSS...
    SSSSSSS.....`),
  sign: art(`
    ..HHHHH..
    .HWWWWWS.
    HWWWWWWWS
    HWKKKKKWS
    HWKKKKKWS
    HWWWWWWWS
    .SWWWWWS.
    ..SSSSS..`),
  go: art(`
    ..HHHHH..
    .HWWFWWS.
    HWWFWWWWS
    HWFFFFFWS
    HWFFFFFWS
    HWWFWWWWS
    .SWWFWWS.
    ..SSSSS..`),
};
const gate = ({ head = [0, 0] as At, dx = 0, gape = 14, eye = G.lamp, look = 0, bars = G.bars0, breath = 0, tail = 0, sign = G.sign }) => {
  const [x, y, mouth] = [3 + dx + head[0], 22 - gape + head[1], [...G.jaw.slice(1, 3), ...G.jaw].slice(14 - gape)];
  return rimmed(60, 36,
    [G.tail, 46, 21], [sign, 50 + tail, 13, 1], ...[28, 34].map((px): [Rows, number, number] => [G.spike, px, 17 + breath]),
    [G.body, 24, 20 + breath], [G.body.slice(14), 24, 34], [G.wing, 34, 16 + breath, 1],
    [mouth, 4 + dx, 36 - gape, 1], [G.head, x, y, 1], [gape > 4 ? G.jaw.slice(1, 3) : [], 4 + dx, y + 14], [eye, x + (eye === G.asleep ? 9 : 10) + look, y + (eye === G.asleep ? 4 : 5)],
    [G.paw, 25, 33, 1], ...(gape > 4 ? [[bars, 2 + dx, 28 - (gape >> 1), 1] as [Rows, number, number, 1]] : []));
};

// Round Down: an adding machine with very good manners. Its smile is five number wheels.
const wheel = (n: number) => [["HWWWS", "HKKKS", "HKWKS", "HKWKS", "HKWKS", "HKKKS", "HWWWS"], ["HWWWS", "HWKWS", "HKKWS", "HWKWS", "HWKWS", "HKKKS", "HWWWS"], ["HWWWS", "HKKKS", "HWWWS", "HWWWS", "HKKKS", "HWWWS", "HWWWS"]][n];
const M = {
  box: art(`
    .....HHHHHHHHHHHHHHHHHHHHHH.....
    ...HHWWWWWWWWWWWWWWWWWWWWWSSS...
    ..HWWWWWWWWWWWWWWWWWWWWWWWWSSS..
    .HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS.
    .HWWWWWWWWWWWWWWWWWWWWWWWWWWSSS.
    HWWWWWWWWWWWWWWWWWWWWWWWWWWWSSSS`),
  row: art(`HWWWWWWWWWWWWWWWWWWWWWWWWWWWSSSS`),
  base: art(`
    HWWWWWWWWWWWWWWWWWWWWWWWWWWSSSSS
    .RFFFFFFFFFFFFFFFFFFFFFFFFFFRRR.
    ..SSSSSSSSSSSSSSSSSSSSSSSSSSSS..`),
  key: art(`
    ..KKKKK..
    .KWWWWWK.
    KWWWWWWWK
    KKKKKKKKK
    KHKEEKKHK
    KHKEEKKHK
    .KHHHHHK.
    ..KKKKK..`),
  open: art(`
    ..KKKKK..
    .KHHHHHK.
    KHKKKKKHK
    KHKEEKKHK
    KHKEEKKHK
    KHKKKKKHK
    .KHHHHHK.
    ..KKKKK..`),
  wink: art(`
    .........
    .........
    .........
    ..KKKKK..
    .KK...KK.
    .K.....K.`),
  wince: art(`
    .........
    .KK......
    ...KKK...
    .....KKK.
    ...KKK...
    .KK......`),
  roll: art(`
    ..HHHHHHHHHHHHHH..
    SSHWWWWWWWWWWWWSSS
    SSHWWWWWWWWWWWWSSS
    ..HSSSSSSSSSSSSS..`),
  tape0: art(`
    ....HHHHH....
    ..HHWKWWWHH..
    .HWWWSSSWWWH.
    HWKWS...SWKWH
    HWWS.....HWWH
    .WWH.....HWWH
    .SS......HWWH
    .........HWWH`),
  tape1: art(`
    ........HHHHHHHHHHHHHH....
    ....HHHHWWKWWKWWKWWWWWH...
    ..HHWWKWWWWWWWWWWWWWWWWH..
    .HWWKWWWWSSSSSSSSSHWWWWWH.
    HWWWWWSSS..........SHWWWWH
    HWWWSS...............HWWWH
    .WWS.................HWWWH
    ..S..................HWWWH`),
  leg: art(`
    .S...
    .S...
    .SS..
    ..S..
    ..W..
    .WW..
    .W...
    .W...
    HWS..
    HWWS.`),
  crank: art(`
    .RFF.
    .FYF.
    .RFF.
    ..S..
    ..W..
    ..W..
    ..W..
    WWWS.
    SSSS.`),
  heap: art(`
    ....HHHHH.....
    ..HHWWKWWHH...
    .HWWKSSSWWWHH.
    HWKWWHHHHWKWWH
    HWWWWWKWWWWWSS
    .SSSSSSSSSSSS.`),
  shoe: art(`
    .HHWS
    HWWWS
    SSSSS`),
};
const teller = ({ x = 13, up = 0, eyes = M.key, look = 0, wheels = [0, 0, 0, 0, 0], slip = [0, 0, 0, 0, 0], crank = 0, tape = M.tape0, tx = 7, extra = [] as [Rows, number, number, 1][] }) => {
  const y = 11 - up, legs = 44 - (y + 23), smile = lay(25, 12, ...wheels.map((n, i): [Rows, number, number] => [wheel(n), i * 5, [0, 2, 3, 2, 0][i] + slip[i]]));
  return rimmed(56, 44,
    ...[8, 21].map((lx): [Rows, number, number] => [M.leg.map((r) => r.replace(/[HW]/g, "S")).slice(-legs), x + lx, 44 - Math.min(10, legs)]),
    ...[3, 25].map((lx): [Rows, number, number] => [M.leg.slice(-legs), x + lx, 44 - Math.min(10, legs)]),
    [crank ? [...M.crank].reverse() : M.crank, x + 30, y + (crank ? 11 : 3)],
    [tape, x + tx, y - 9, 1], [M.roll, x + 6, y - 3, 1],
    [[...M.box, ...Array<string>(14).fill(M.row[0]), ...M.base], x, y],
    [eyes, x + 4, y + 1], [eyes === M.wince ? flipX(eyes) : eyes, x + 17, y + 1],
    ...(look ? [6, 19].map((ex): [Rows, number, number] => [["KKEEK", "KKEEK"].map((r) => (look > 0 ? r : "EEKKK")), x + ex, y + 5]) : []),
    [smile, x + 2, y + 10, 1], ...extra);
};

// All Stops: a dragon as long as a train, with a face at both ends.
const T = {
  car: art(`
    .....H.....
    ..HHHWHHH..
    .HWWWWWWWS.
    HWKKKKKKKWS
    HWKYYFFFKWS
    HWKYFFFFKWS
    HWKKKKKKKSS
    HWWWWWWWSSS
    .SSSSSSSSS.
    ..WS...WS..
    .WWS..WWS..`),
  head: art(`
    ...............HH...
    ..............HWS...
    .............HWWS.HH
    ..HHH..HHHHHHWWS.HWS
    .HWWWHHWWWWWWWSSHWS.
    HWWWWWWKKKKKWWWWSSS.
    HWKWWWKKKKKKKWWWWSSS
    HWWWWWKKKKKKKWWWWSSS
    HWWWWWKKKKKKKWWWWSSS
    HWWWWWWKKKKKWWWWSSSS
    SWWWWWWWWWWWWWWWSSS.
    .KHKHKHKKKKWWWWWSSS.
    .HWWWWWWWWWKKWWSSS..
    ..SSSSSSSSSSSSSS....`),
  eye: art(`
    .......
    ..EEE..
    ..EHE..
    ..EEE..
    .......`),
  tired: art(`
    WWWWWWW
    WWWWWWW
    KKKKKKK
    KKFFFKK
    WKKKKKW`),
  shut: art(`
    WWWWWWW
    WWWWWWW
    KWWWWWK
    WKKKKKW
    WWWWWWW`),
  ouch: art(`
    KKKWWWW
    WWKKKWW
    WWWWKKK
    WWKKKWW
    KKKWWWW`),
};
const train = ({ a = [3, 30] as At, b = [21, 4] as At, back = 0, bite = 0, eye = T.eye, look = 0, lit = 6,
  cars = [[17, 35], [27, 35], [37, 35], [47, 29], [48, 20], [39, 13]] as At[] }) => {
  const face = bite
    ? lay(20, 16, [T.head, 0, 0], [[".KHKHKHKKKKWWWWWSSS.", ".KRRRRRRKKKWWWWWSSS."], 0, 11], [T.head.slice(11), 0, 13], [eye, 6 + look, 5])
    : lay(20, 14, [T.head, 0, 0], [eye, 6 + look, 5]);
  return rimmed(60, 46,
    ...cars.map(([x, y], i): [Rows, number, number, 1] => [(i < lit ? T.car : T.car.map((r) => r.replace(/[YF]/g, "K"))).slice(0, y < 34 ? 9 : 11), x, y, 1]).reverse(),
    [back ? flipX(face) : face, ...b, 1], [face, ...a, 1]);
};

// Morrow: ash hills, the wall, black towers, one bell tower, the tram on its viaduct, and a speaker on every corner.
type Ink = StoryArt["backdrop"]["rects"][number]["ink"];
const inked = (ink: Ink, ...boxes: [x: number, y: number, w: number, h: number][]) => boxes.map(([x, y, w, h]) => ({ ink, x, y, w, h }));
const MORROW: StoryArt["backdrop"]["rects"] = [
  ...inked("farther", [31, 22, 9, 2], [26, 24, 15, 9], [63, 21, 13, 2], [54, 23, 25, 10]),
  ...inked("farther", [2, 14, 8, 19], [4, 10, 4, 4], [42, 15, 8, 18], [44, 12, 4, 3], [80, 9, 10, 24], [82, 6, 5, 3]),
  ...inked("far", [0, 34, 96, 4], ...[1, 13, 25, 37, 49, 61, 73, 85].map((x): [number, number, number, number] => [x, 33, 5, 1])),
  ...inked("far", [13, 15, 11, 2], [15, 13, 7, 2], [17, 10, 3, 3], [13, 17, 2, 8], [22, 17, 2, 8], [13, 25, 11, 8]),
  ...inked("line", [18, 5, 1, 5], [18, 17, 1, 1], [17, 18, 3, 2], [16, 20, 5, 2], [15, 22, 7, 1]),
  ...inked("far", [0, 43, 96, 2], ...[4, 27, 50, 73].map((x): [number, number, number, number] => [x, 45, 4, 11])),
  ...inked("line", [0, 42, 96, 1], [0, 28, 96, 1]),
  ...inked("line", [34, 35, 19, 1], [33, 36, 21, 1], [33, 39, 21, 2], [33, 37, 2, 2], [39, 37, 2, 2], [46, 37, 2, 2], [52, 37, 2, 2], [36, 41, 3, 1], [48, 41, 3, 1], [43, 29, 1, 6]),
  ...inked("lit", [35, 37, 4, 2]),
  ...inked("line", [57, 16, 1, 26], [53, 17, 4, 2], [51, 16, 2, 4], [58, 18, 3, 2], [61, 17, 2, 4]),
  { ink: "lit", x: 57, y: 14, w: 1, h: 1, blink: 1 },
  ...inked("line", [84, 13, 1, 2], [87, 18, 1, 2], [5, 17, 1, 2], [46, 19, 1, 2]),
];

export const twice: StoryArt = {
  backdrop: { rects: MORROW },
  foes: {
    turnstile: {
      frames: [
        gate({}), gate({ breath: 1, head: [0, 1], look: -1, tail: 1 }), gate({ bars: G.bars1, look: 1 }),
        gate({ dx: 3, head: [1, -2], eye: G.ouch, bars: G.bars1, tail: 1 }), gate({ dx: 2, head: [0, 1], eye: G.ouch, breath: 1 }),
        gate({ dx: 3, head: [0, -2], bars: G.bars1, tail: -1 }), gate({ dx: -2, head: [-1, 0], bars: G.whirl, breath: 1, look: -1, tail: 1 }),
        gate({ bars: G.whirl, eye: G.half, sign: G.go }), gate({ gape: 9, breath: 1, bars: G.bars1, eye: G.half, sign: G.go }), gate({ gape: 3, breath: 2, eye: G.asleep, sign: G.go }),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6, 6], fall: [7, 7, 8, 9],
    },
    "round-down": {
      frames: [
        teller({}), teller({ up: -1, look: 1 }), teller({ look: -1 }),
        teller({ x: 16, eyes: M.wince, slip: [1, -2, 0, -1, 2], tx: 9 }), teller({ x: 15, up: -2, eyes: M.wince, wheels: [2, 0, 2, 0, 2], slip: [-1, 1, -1, 1, 0] }),
        teller({ x: 15, up: 1, crank: 1, wheels: [2, 2, 2, 2, 2] }), teller({ x: 11, up: -2, crank: 1, look: -1, tape: M.tape1, tx: -11 }),
        teller({ eyes: M.open, wheels: [1, 0, 0, 0, 0] }), teller({ up: -4, eyes: M.open, wheels: [1, 1, 1, 2, 0], crank: 1 }), teller({ up: -10, eyes: M.wink, wheels: [1, 1, 1, 1, 1], crank: 1, extra: [[M.shoe, 17, 41, 1], [M.shoe, 35, 41, 1], [M.heap, 0, 38, 1]] }),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6, 6], fall: [7, 8, 8, 9],
    },
    "all-stops": {
      frames: [
        train({}), train({ a: [3, 31], b: [22, 3], back: 1 }), train({ b: [21, 5], look: -1, cars: [[17, 35], [27, 34], [37, 35], [47, 30], [48, 21], [39, 14]] }),
        train({ a: [8, 28], b: [26, 6], eye: T.ouch, cars: [[21, 34], [29, 35], [38, 34], [47, 30], [49, 22], [42, 14]] }), train({ a: [6, 31], b: [25, 2], back: 1, eye: T.ouch }),
        train({ a: [9, 29], b: [27, 3], look: -1, cars: [[22, 35], [30, 35], [38, 35], [47, 30], [49, 21], [43, 12]] }), train({ a: [0, 30], b: [7, 12], bite: 1, look: -1, cars: [[15, 35], [26, 35], [37, 35], [47, 28], [38, 20], [26, 16]] }),
        train({ eye: T.tired, b: [21, 7], back: 1, cars: [[17, 35], [27, 35], [37, 35], [47, 31], [48, 23], [39, 16]] }),
        train({ a: [1, 32], b: [33, 20], eye: T.tired, back: 1, lit: 4, cars: [[16, 35], [26, 35], [37, 35], [15, 27], [25, 25], [33, 27]] }),
        train({ a: [0, 32], b: [40, 32], eye: T.shut, back: 1, lit: 1, cars: [[25, 21], [16, 33], [34, 33], [25, 35], [18, 26], [32, 26]] }),
      ],
      idle: [0, 1, 0, 2], hit: [3, 4], attack: [5, 6, 6], fall: [7, 7, 8, 9],
    },
  },
};
