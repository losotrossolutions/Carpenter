/** Modo de trabajo del proyecto respecto al consumo de tablero. */
export type BoardProjectMode = 'free' | 'board_optimized';

/** Tablero estándar (chapa / MDF) en metros. */
export type BoardSpec = {
  width: number;
  height: number;
  thickness: number;
};

/** Pieza plana lista para nesting en la placa. */
export type FlatPiece = {
  id: string;
  width: number;
  height: number;
  materialId: string;
  moduleId: string;
  sourcePanelId: string;
};

export type PlacedPiece = {
  pieceId: string;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type BoardLayoutResult = {
  placedPieces: PlacedPiece[];
  /** Área de tablero no cubierta por piezas colocadas (m²). */
  wasteArea: number;
  boardArea: number;
  unplacedPieceIds: string[];
};

/** Motor sustituible (MVP = guillotine por filas). */
export type BoardLayoutEngine = (board: BoardSpec, pieces: FlatPiece[]) => BoardLayoutResult;
