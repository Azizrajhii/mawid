export const ARRIVAL_MS: number
export function reducedMotion(): boolean
export function scrollBehavior(): 'auto' | 'smooth'
export interface ArrivalRow { ref: string; status: string; date: string; start: string; practitioner_id: string; booked_at: string }
export function createArrivals(): (rows: ArrivalRow[]) => { ref: string; kind: 'new' | 'changed' }[]
export function hasPlayed(id: string): boolean
export function markPlayed(id: string): void
export function swapIn(el: Element | null, step?: number): void
export function bump(el: Element | null): void
