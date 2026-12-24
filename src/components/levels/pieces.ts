import { ChessBishop, ChessKing, ChessKnight, ChessPawn, ChessQueen, ChessRook, Swords } from "lucide-react";
import type { Foe } from "@/lib/duel";

export const PIECE = { Ronin: Swords, Pawn: ChessPawn, Knight: ChessKnight, Bishop: ChessBishop, Rook: ChessRook, Queen: ChessQueen, King: ChessKing } satisfies Record<Foe, unknown>;
