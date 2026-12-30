// Romanized on screen, Devanagari for Nepali speech. The same cue drives
// both outputs, including when a line is repeated by another resident.
export const lift = { id: 'lift', caption: 'malai tya samma xodinuna', spoken: 'मलाई त्यहाँसम्म छोडिदिनु न।' } as const

export const greetings = [
  { id: 'hello', caption: 'k xa hjr', spoken: 'के छ हजुर?' },
  { id: 'driver', caption: 'kati handsome driver', spoken: 'कति ह्यान्डसम ड्राइभर!' },
  { id: 'momo', caption: 'tato tato momo khanus na', spoken: 'तातो तातो मम खानुस् न!' },
  { id: 'bazaar', caption: 'bazar januhunchha ho?', spoken: 'बजार जानुहुन्छ हो?' },
  { id: 'namaste', caption: 'namaste hajur', spoken: 'नमस्ते हजुर!' },
  { id: 'where', caption: 'kata jana lagnu bhako?', spoken: 'कता जान लाग्नु भाको?' },
  { id: 'tea', caption: 'chiya khayera janus hai', spoken: 'चिया खाएर जानुस् है।' },
] as const

export const warnings = [
  { id: 'slow', caption: 'bistarai chala marlas', spoken: 'बिस्तारै चला, मर्लास्!' },
  { id: 'jatha', caption: 'bistrai chala, jatha', spoken: 'बिस्तारै चला, जाठा!' },
  { id: 'horn', caption: 'ghumtima horn bajaunus hai', spoken: 'घुम्तीमा हर्न बजाउनुस् है!' },
  { id: 'bend', caption: 'agadi ghumti chha hai', spoken: 'अगाडि घुम्ती छ है!' },
] as const

export const repaired = {
  id: 'fixed', caption: 'la hai, gadi thik bhayo. aba janus!', spoken: 'ल है, गाडी ठीक भयो। अब जानुस्!',
} as const

export const rideLines = {
  seat: { id: 'seat', caption: 'la, ma ta base hai', spoken: 'ल, म त बसें है।' },
  stop: { id: 'stop', caption: 'yatai sidema roknus na', spoken: 'यतै साइडमा रोक्नुस् न।' },
  board: { id: 'board', caption: 'la, jaaun hai', spoken: 'ल, जाऔँ है।' },
  here: { id: 'here', caption: 'yahi rokidinus na', spoken: 'यहीँ रोकिदिनुस् न।' },
  thanks: { id: 'thanks', caption: 'dhanyabad hajur, feri bhetaula', spoken: 'धन्यवाद हजुर, फेरि भेटौँला।' },
  fare: { id: 'fare', caption: 'la hai, bhada linus', spoken: 'ल है, भाडा लिनुस्।' },
} as const

export type Voice = 'woman' | 'man'
export type Line = typeof repaired | typeof lift | (typeof rideLines)[keyof typeof rideLines] | (typeof greetings)[number] | (typeof warnings)[number]
