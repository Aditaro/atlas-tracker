import { ChessBishop, ChessKing, ChessKnight, ChessPawn, ChessQueen, ChessRook } from "lucide-react";

const RANK = [[30, ChessKing], [25, ChessQueen], [16, ChessRook], [12, ChessBishop], [5, ChessKnight], [1, ChessPawn]] as const;

/** A pawn that keeps going becomes a queen. Changes with the title, see TITLES in lib/progress. */
export function RankIcon({ level, ...props }: { level: number } & Omit<React.ComponentProps<"svg">, "ref">) {
  const Piece = RANK.find(([from]) => level >= from)?.[1] ?? ChessPawn;
  return <Piece aria-hidden strokeWidth={1.5} {...props} />;
}
