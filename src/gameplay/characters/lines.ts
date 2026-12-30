// Romanized on screen, Devanagari for Nepali speech. The same cue drives
// both outputs, including when a line is repeated by another resident.
export const greetings = [
  { id: 'hello', caption: 'k xa hjr', spoken: 'के छ हजुर?' },
  { id: 'lift', caption: 'malai tya samma xodinuna', spoken: 'मलाई त्यहाँसम्म छोडिदिनु न।' },
  { id: 'driver', caption: 'kati handsome driver', spoken: 'कति ह्यान्डसम ड्राइभर!' },
  { id: 'namaste', caption: 'namaste hajur', spoken: 'नमस्ते हजुर!' },
  { id: 'where', caption: 'kata jana lagnu bhako?', spoken: 'कता जान लाग्नु भाको?' },
  { id: 'tea', caption: 'chiya khayera janus hai', spoken: 'चिया खाएर जानुस् है।' },
] as const

export const warnings = [
  { id: 'slow', caption: 'bistarai chala marlas', spoken: 'बिस्तारै चला, मर्लास्!' },
  { id: 'bend', caption: 'agadi ghumti chha hai', spoken: 'अगाडि घुम्ती छ है!' },
] as const

export type Line = (typeof greetings)[number] | (typeof warnings)[number]
