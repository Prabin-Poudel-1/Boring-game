import type { Level, Stop } from './stops'

export interface Shot { x: number; y: number }

export function sight(seconds: number, level: Level): Shot {
  const phase = seconds * (1.25 + level * 0.65)
  return { x: Math.cos(phase) * 128, y: Math.sin(phase * 1.45) * (level - 1) * 17 }
}

export function points(shot: Shot) {
  return Math.max(0, 5 - Math.floor(Math.hypot(shot.x, shot.y) / 14))
}

export const archeryGoal = (level: Level) => 6 + 2 * level

export const goods = [
  { name: 'Rice', kg: 6, price: 90 }, { name: 'Apples', kg: 4, price: 80 },
  { name: 'Tea', kg: 1, price: 70 }, { name: 'Salt', kg: 3, price: 40 },
  { name: 'Lentils', kg: 5, price: 100 }, { name: 'Wool', kg: 2, price: 60 },
  { name: 'Millet', kg: 7, price: 110 }, { name: 'Copper', kg: 8, price: 160 },
  { name: 'Butter', kg: 3, price: 120 },
] as const

export function order(level: Level) {
  return [
    { kg: 9, budget: 140, count: 2, stock: 5 },
    { kg: 13, budget: 230, count: 3, stock: 7 },
    { kg: 19, budget: 330, count: 4, stock: 9 },
  ][level - 1]
}

export function loadTotals(items: number[]) {
  return items.reduce((sum, i) => ({
    kg: sum.kg + goods[i].kg, price: sum.price + goods[i].price,
  }), { kg: 0, price: 0 })
}

// Ports clockwise from north. Each board has a continuous solution from
// the spring at the top left to the terrace at the bottom right.
const paths = [
  [0, 1, 4, 3, 6, 7, 8],
  [0, 4, 8, 9, 5, 1, 2, 6, 7, 11, 10, 14, 15],
  [0, 1, 6, 5, 10, 15, 20, 21, 16, 11, 12, 7, 2, 3, 4, 9, 8, 13, 18, 17, 22, 23, 24],
]
export function rotate(mask: number) {
  return ((mask << 1) & 15) | (mask >> 3)
}

export function channels(level: Level, shuffled = true) {
  const n = level + 2, path = paths[level - 1]
  const port = (delta: number) => delta === -n ? 1 : delta === 1 ? 2 : delta === n ? 4 : 8
  const board = Array.from<number>({ length: n * n }).fill(3)
  path.forEach((cell, i) => {
    const incoming = i === 0 ? 8 : port(path[i - 1] - cell)
    const outgoing = i === path.length - 1 ? 2 : port(path[i + 1] - cell)
    board[cell] = incoming | outgoing
  })
  if (shuffled) {
    for (let i = 0; i < board.length; i++) {
      const turns = i === 0 ? 1 : Math.floor(Math.random() * 4)
      for (let r = 0; r < turns; r++) board[i] = rotate(board[i])
    }
  }
  return board
}

export function flow(board: number[]) {
  const n = Math.sqrt(board.length)
  const wet = new Set<number>()
  let cell = 0, incoming = 8
  while (board[cell] & incoming && !wet.has(cell)) {
    wet.add(cell)
    const exit = board[cell] ^ incoming
    if (exit === 2 && cell === board.length - 1) return { wet, solved: true }
    if ((exit === 2 && cell % n === n - 1) || (exit === 8 && cell % n === 0)) break
    cell += exit === 1 ? -n : exit === 2 ? 1 : exit === 4 ? n : -1
    incoming = rotate(rotate(exit))
  }
  return { wet, solved: false }
}

export type Attempt =
  | { kind: 'market'; items: number[] }
  | { kind: 'archery'; shots: Shot[] }
  | { kind: 'water'; board: number[] }

export function solved(stop: Stop, attempt: Attempt) {
  if (stop.kind !== attempt.kind) return false
  const level = stop.level
  if (attempt.kind === 'water') {
    const layout = channels(level, false)
    return attempt.board.length === layout.length && layout.every((mask, i) => {
      const value = attempt.board[i]
      return [mask, rotate(mask), rotate(rotate(mask)), rotate(rotate(rotate(mask)))].includes(value)
    }) && flow(attempt.board).solved
  }
  if (attempt.kind === 'archery') {
    return attempt.shots.length === 3 &&
      attempt.shots.reduce((sum, hit) => sum + points(hit), 0) >= archeryGoal(level)
  }
  const goal = order(level), items = attempt.items
  if (items.length !== goal.count || new Set(items).size !== items.length ||
      items.some(i => !Number.isInteger(i) || i < 0 || i >= goal.stock)) return false
  const load = loadTotals(items)
  return load.kg === goal.kg && load.price <= goal.budget
}
