export type Project = {
  id: string;
  name: string;
  createdAt: string;
};

export type Room = {
  id: string;
  projectId: string;
  width: number;
  height: number;
  depth: number;
};

export type Material = {
  id: string;
  name: string;
  price: string;
};

export type ModuleItem = {
  id: string;
  roomId: string;
  type: string;
  width: number;
  height: number;
  depth: number;
  /** Centro del módulo en el eje X (ancho de la habitación), origen en el centro. */
  posX?: number;
  /** Centro del módulo en el eje Z (fondo de la habitación). */
  posZ?: number;
  materialId: string;
  material?: Material;
};

export type Quote = {
  id: string;
  projectId: string;
  totalPrice: string;
};
