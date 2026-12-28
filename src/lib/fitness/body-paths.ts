/**
 * The drawing every muscle map uses. Atlas's own artwork: one half of a body on a 200 x 400 canvas, the middle at x = 0,
 * and the other half is the same shapes flipped, so the figure is always symmetric.
 *
 * Shapes run past the edge of the body on purpose. The drawing cuts them off at the outline, and a later shape
 * covers an earlier one, so there are never gaps between them. Order matters.
 */
import type { MuscleSlug } from "@/lib/fitness/muscles";

export type BodyView = "front" | "back";

export const BODY_VIEW_BOX = "-102 2 204 396";

/** Neck, shoulder, arm, hand, side, leg and foot. Starts and ends a little past the middle, so no seam shows. */
export const OUTLINE =
  "M-2 50L11 50C11 57 11 62 12.5 66C16 71 28 73 38 76.5C52 77 61 87 62 101C62.5 108 65 113 67.5 120C71 130 73 139 74.5 148C81 160 87 179 90 196C95 201 99 208 100 217C100.5 225 99.5 232 97.5 237C96.5 240 94 240 94 237C93.5 241 90.5 241.5 90 238C88.5 240 86.5 239 86.5 236L86 222C85.5 226 84.5 230 82.5 231C80 231 79.5 227 79.5 223C79 215 79 208 80 201C73 190 61 175 57 159C52 148 47 136 44 122C44 137 38 152 35 166C34 177 36 187 39 196C44 212 45.5 228 44.5 243C43.5 262 39 276 36.5 290C36 299 39.5 307 40 319C40 337 32 352 30 368C30.5 375 34 380 38 385C41.5 390 40 394 34 394L18 394C13 394 12 390 13 384C14.5 378 16 373 16 367C15 350 9 335 9 317C9 306 14 300 14 290C13 266 6 242 2.5 217C2 213.5 1.5 212.5 0 212.5L-2 212.5";

/** The head, on top of the neck, and what is drawn on it. Never coloured. */
export const HEAD = "M-2 8C10 7 20 15 20 28C23.5 27 24 33 22.5 37C21.5 40.5 20 41 19 40C17.5 50 9 60 0 60.5L-2 60.5";
export const HAIR: Record<BodyView, string> = {
  front: "M-2 21C6 21.5 11 20 14.5 16.5C16.5 21 18.5 25 20 28C20 15 10 7 -2 8Z",
  back: "M-2 8C10 7 20 15 20 28L18.5 43C15 47 12 50 9.5 54C6 51.5 3 50.5 -2 50.5Z",
};

/** Half a body's muscles, in the order they are drawn. */
export const MUSCLE_SHAPES: Record<BodyView, readonly (readonly [MuscleSlug, string])[]> = {
  front: [
    ["trapezius", "M8 60L12 62C15 70 28 72 46 74L40 84L14 84C13 78 11 70 8 60Z"],
    ["obliques", "M22 138C30 134 44 128 56 128L56 180L40 196C33 197 26 201 20 208Z"],
    ["serratus", "M22 116L56 108L56 144C49 151 43 153 39 150C38 145 35 143 32 144C31 138 29 136 26 137Z"],
    ["abs", "M0 110L15 118C21 121 24 126 24.5 134C25.5 152 25 172 21 187C16 199 8 208 0 210Z"],
    ["chest", "M0 85C7 81 18 80 28 80C40 82 48 94 47 107C44 117 35 123 24 123.5C13 124 4 121 0 113Z"],
    ["forearm", "M52 160C60 166 68 160 72 146L84 146L98 194C90 194 83 198 77 206L54 180Z"],
    ["biceps", "M42 106C50 106 58 111 64 117L80 118L80 146C76 156 65 160 58 154C50 146 45 132 42 118Z"],
    ["deltoids", "M29 80C36 74 50 70 70 76L74 118C70 121 66 120 63 117C58 111 52 108 46 106C45 95 39 85 29 80Z"],
    ["adductors", "M0 212L3 212C11 213 17 218 20.5 226C18 240 17 256 15 272L0 262Z"],
    ["hip-flexors", "M21 206C27 201 34 197 46 192L46 210C36 209 27 215 20.5 226C17 219 13 215 8 212C13 210 17 208 21 206Z"],
    ["quadriceps", "M20 226C26 214 36 208 52 209L52 262L36 281C32 288 28 285 27 279C25 287 18 287 15.5 278C13 262 15 242 20 226Z"],
    ["calves", "M4 304C12 297 19 303 20 314C21 332 19 346 15 362L4 344Z"],
    ["tibialis", "M22 304C28 297 35 296 46 300L46 346L30 362C27 366 23 366 22 361C24 344 24 322 22 304Z"],
  ],
  back: [
    ["upper-back", "M0 90L28 74L50 78L58 108L56 142L37 172C28 172 18 166 12 156C8 148 4 144 0 142Z"],
    ["obliques", "M16 160C22 166 30 169 46 166L46 194L16 194Z"],
    ["lower-back", "M0 136C6 144 12 152 17 162C21 172 23 182 22 194L0 204Z"],
    ["trapezius", "M0 46L12 50C13 66 22 72 44 74C38 82 28 88 20 95C14 108 7 128 0 142Z"],
    ["forearm", "M52 158C60 164 68 158 72 148L84 146L98 194C90 194 83 198 77 206L54 180Z"],
    ["triceps", "M42 106C50 106 58 111 64 117L80 118L80 150C75 156 71 148 67 147C64 149 64 158 58 156C50 148 45 134 42 120Z"],
    ["deltoids", "M32 82C38 74 52 70 70 76L74 118C70 121 66 120 62 117C56 112 50 109 45 107C44 97 40 88 32 82Z"],
    ["hamstring", "M0 218L52 214L52 262L38 280C34 290 29 288 28 278C25 274 23 276 22 282C20 290 15 289 14 280L0 262Z"],
    ["gluteal", "M0 202C5 189 30 180 42 194C50 206 50 222 42 231C32 240 6 241 0 226Z"],
    ["calves", "M4 306C12 296 20 298 25 302C31 296 38 298 48 306L48 336C40 350 32 352 28 342C26 338 23 338 21 343C18 352 11 348 4 334Z"],
  ],
};

/** Lines inside a muscle. Too fine for a small figure, so only a large one draws them. */
export const DETAIL: Record<BodyView, readonly string[]> = {
  front: ["M2 137C9 134 17 134 24 137", "M2 154C9 151 17 151 24.5 154", "M2 171C9 168 17 168 23.5 171", "M33 215C28 236 27 258 27 279"],
  back: ["M22 96C27 106 36 112 46 112", "M29 240C27 254 27 266 28 278", "M24.5 304C25.5 316 25 328 24.5 338", "M61 118C60 128 62 138 66 146"],
};
