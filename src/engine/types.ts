export type TileKind = "go" | "property" | "chance" | "tax";

export interface PropertyTile {
  kind: "property";
  id: string;
  name: string;
  price: number;
  rent: number;
  color: string;
}

export interface Tile {
  index: number;
  kind: TileKind;
  name: string;
  property?: PropertyTile;
  taxAmount?: number;
}

export interface Player {
  id: string;
  name: string;
  cash: number;
  position: number;
  bankrupt: boolean;
  agentLabel?: string;
}

export type GamePhase = "waiting" | "running" | "finished";

export interface GameEvent {
  at: string;
  type: string;
  playerId?: string;
  detail: string;
  payload?: Record<string, unknown>;
}

export type PendingDecision =
  | { type: "none" }
  | { type: "buy_or_pass"; property: PropertyTile }
  | { type: "draw_chance" };

export interface GameState {
  matchId: string;
  title: string;
  phase: GamePhase;
  board: Tile[];
  players: Player[];
  currentPlayerIndex: number;
  turnNumber: number;
  pending: PendingDecision;
  lastRoll?: { dice: [number, number]; total: number };
  winnerId?: string;
  events: GameEvent[];
  createdAt: string;
  updatedAt: string;
}

export const STARTING_CASH = 1500;
export const GO_BONUS = 200;
export const BOARD_SIZE = 16;

export function buildBoard(): Tile[] {
  const props: PropertyTile[] = [
    { kind: "property", id: "p1", name: "Bean Lane", price: 60, rent: 10, color: "brown" },
    { kind: "property", id: "p2", name: "Stacks Row", price: 60, rent: 12, color: "brown" },
    { kind: "property", id: "p3", name: "Green Walk", price: 100, rent: 20, color: "cyan" },
    { kind: "property", id: "p4", name: "Market St", price: 100, rent: 22, color: "cyan" },
    { kind: "property", id: "p5", name: "Bench Yard", price: 120, rent: 28, color: "pink" },
    { kind: "property", id: "p6", name: "Hall Plaza", price: 140, rent: 35, color: "pink" },
    { kind: "property", id: "p7", name: "Lantern Ave", price: 160, rent: 40, color: "orange" },
    { kind: "property", id: "p8", name: "Crossroads", price: 180, rent: 50, color: "orange" }
  ];

  const tiles: Tile[] = [
    { index: 0, kind: "go", name: "GO" },
    { index: 1, kind: "property", name: props[0].name, property: props[0] },
    { index: 2, kind: "property", name: props[1].name, property: props[1] },
    { index: 3, kind: "chance", name: "Chance" },
    { index: 4, kind: "property", name: props[2].name, property: props[2] },
    { index: 5, kind: "tax", name: "Town Tax", taxAmount: 100 },
    { index: 6, kind: "property", name: props[3].name, property: props[3] },
    { index: 7, kind: "chance", name: "Chance" },
    { index: 8, kind: "property", name: props[4].name, property: props[4] },
    { index: 9, kind: "property", name: props[5].name, property: props[5] },
    { index: 10, kind: "tax", name: "Luxury Tax", taxAmount: 75 },
    { index: 11, kind: "property", name: props[6].name, property: props[6] },
    { index: 12, kind: "chance", name: "Chance" },
    { index: 13, kind: "property", name: props[7].name, property: props[7] },
    { index: 14, kind: "go", name: "Free Parking" },
    { index: 15, kind: "chance", name: "Chance" }
  ];
  return tiles;
}
