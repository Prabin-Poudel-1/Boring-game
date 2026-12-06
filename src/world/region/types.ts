export interface Point { x: number; z: number }
export interface GroundPoint extends Point { y: number }
export type RoadKind = 'asphalt' | 'gravel' | 'dirt'
export type SettlementKind = 'valley' | 'mountain' | 'highland'
export interface RoadSample extends GroundPoint { s: number }
export interface Road { id: string; name: string; kind: RoadKind; width: number; nodes: [string,string]; points: RoadSample[]; length: number }
export interface Settlement extends GroundPoint { id: string; name: string; kind: SettlementKind }
export interface Building extends GroundPoint { id: string; settlementId: string; kind: SettlementKind; shop: boolean; width: number; depth: number; height: number; yaw: number }
export interface Spawn extends GroundPoint { id: string; name: string; heading: number }
export interface Landmark extends GroundPoint { id: string; name: string }
export interface Bridge { id:string; roadId:string; startS:number; endS:number; width:number; a:GroundPoint; b:GroundPoint }
export interface NearestRoad extends GroundPoint { road:Road; distance:number; s:number; dx:number; dz:number }
export interface RiverSection { x:number; z:number; y:number; halfWidth:number }
