import { art, flipY, lay, rimmed, type Rows } from "../compose";

/** You: a small knight with a scarf. The inks are listed in ../compose. */
const head = art(`
H...............H
HH.............HW
WH.............WW
WWH...........WWS
.WWH..HHWWW..WWS.
.WWWWHWWWWWWWWS..
..WWHWWWWWWWSS...
...HWWWWWWWWWS...
...WWKKKWKKKWS...
...WKEKKKKKEKS...
...WKEEKKKEEKS...
...WWKKKKKKKWS...
....WWWKKKWSS....
.....SWWKWSS.....`);
const torso = art(`
..AAAAAAA..
.AABAAAABA.
..WWWWWWS..
.HWWWWWWSS.
.WWWWWWWSS.
.SWWWWWSSS.
..SSSSSSS..`);
const stand = art(`
..WWW.WWS..
..WW...WS..
..WW...WS..
.WWW..WWS..`);
const lunge = art(`
...WWWWWWS...
..WWW...WWS..
.WW......WS..
WWW......WWS.`);
const tail0 = art(`
......AAAA
..AAAAAAAB
AAAAAABBB.
.AABBB....
..B.......`);
const tail1 = art(`
.......AAA
...AAAAAAB
.AAAAAABB.
AAAABBB...
.AB.......`);
const tail2 = art(`
AAA.......
.AAAAAAAAA
..BAAAAAAB
...BBBBBB.`);
const hand = art(`
HW
WS`);
const sword = art(`
..........HH
.........HHW
........HHE.
.......HHE..
......HHE...
.....HHE....
.A..HHE.....
.AAHHW......
..AAW.......
..SAAA......
.SS..A......
SS..........`);
const swordUp = art(`
..H..
.HHE.
.HHE.
.HHE.
.HHE.
.HHE.
.HHE.
.HHE.
.HHE.
.HHE.
AAAAA
..S..
..S..
..S..`);
const swordOut = art(`
...A...........
...A...........
SSSAHHHHHHHHHH.
...AHHHHHHHHHHH
...AEEEEEEEEEE.
...A...........`);
const arc = art(`
HH............
.HHHH.........
...AHHH.......
.....AHHH.....
......AAHH....
.......AAHH...
........AAHH..
.........AHH..
.........AAHH.
..........AHH.
..........AHH.
..........AHH.
.........AAH..
.........AH...
........AH....
.......A......`);
const spark0 = art(`
.......
...Y...
..YFY..
.YFYFY.
..YFY..
...Y...
.......`);
const spark1 = art(`
...F.......F...
................
......Y.........
.F...YYY...F....
......Y.........
................
..F.......F.....`);
const spark2 = art(`
.....F..........
...............F
F...............
................
.............F..
.F..............
.......F........`);

type Pose = { tail?: Rows; dy?: number; dx?: number; legs?: Rows; sword?: [Rows, number, number]; hand?: [number, number]; cut?: boolean };
const you = ({ tail = tail0, dy = 0, dx = 0, legs = stand, sword: blade = [sword, 20, 16], hand: [hx, hy] = [20, 26], cut }: Pose) => rimmed(48, 34,
  [tail, 3 + dx, 22 + dy], [legs, 11, 30], [head, 8 + dx, 10 + dy], [torso, 11 + dx, 23 + dy], ...(cut ? [[arc, 26, 8] as [Rows, number, number]] : []), [blade[0], blade[1], blade[2] + dy, 1], [hand, hx, hy + dy]);

/** 0 to 2 stand, 3 raise, 4 cut, 5 follow through, 6 block. */
export const HERO: Rows[] = [
  you({}), you({ tail: tail1, dy: 1 }), you({ tail: tail2 }),
  you({ dx: -1, tail: tail1, sword: [swordUp, 21, 7], hand: [22, 19] }),
  you({ dx: 2, dy: 1, legs: lunge, sword: [swordOut, 23, 22], hand: [24, 24], cut: true }),
  you({ dx: 2, dy: 1, tail: tail2, legs: lunge, sword: [flipY(sword), 23, 22], hand: [23, 23] }),
  you({ dx: 2, dy: 1, tail: tail1, legs: lunge, sword: [sword, 23, 13], hand: [23, 23] }),
];
/** Where a blow lands. The last frame is empty. */
export const SPARK: Rows[] = [lay(16, 9, [spark0, 4, 1]), lay(16, 9, [spark1, 0, 1]), lay(16, 9, [spark2, 0, 1]), lay(16, 9)];
