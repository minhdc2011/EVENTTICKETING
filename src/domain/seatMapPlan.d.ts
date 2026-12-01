export const SUPER_CONCERT_MAP_URL: string;
export const MAX_SEATED_TOTAL: number;
export interface MapZoneTemplate {
  code: string;
  name: string;
  type: 'GHE_NGOI' | 'DUNG_STAND';
  weight: number;
  basePrice: number;
  color: string;
  benefits: string;
}
export interface PlannedTier {
  code: string;
  name: string;
  type: 'GHE_NGOI' | 'DUNG_STAND';
  price: number;
  capacity: number;
  color: string;
  benefits: string;
  minPerOrder: number;
  maxPerOrder: number;
}
export const MAP_ZONE_TEMPLATES: MapZoneTemplate[];
export function allocateByWeight(total: number, weights: number[]): number[];
export function planSuperConcertTiers(total: number, cheapestPrice?: number): PlannedTier[];
export function tiersMatchSuperConcertMap(tiers: ReadonlyArray<{code?: string}> | null | undefined): boolean;
export function tiersWithoutMap<T extends {type?: string}>(tiers: T[] | null | undefined): Array<T & {type: 'DUNG_STAND'}>;
export function totalCapacity(tiers: ReadonlyArray<{capacity?: number}> | null | undefined): number;
export function seatedCapacity(tiers: ReadonlyArray<{type?: string; capacity?: number}> | null | undefined): number;
