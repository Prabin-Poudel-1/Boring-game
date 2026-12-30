import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { PerspectiveCamera } from 'three'

const server = await createServer({server:{middlewareMode:true},appType:'custom'})
try {
  const load = file => server.ssrLoadModule('/src/' + file + '.ts')
  const { ResidentSpeech, selectVoice } = await load('systems/audio/ResidentSpeech')
  const { greetings, warnings } = await load('gameplay/characters/lines')
  const { Chatter } = await load('gameplay/characters/chatter')

  const hindi = {lang:'hi-IN',localService:true}, nepali = {lang:'ne-NP',localService:false}
  const local = {lang:'ne_NP',localService:true}
  assert.equal(selectVoice([hindi,nepali]),nepali)
  assert.equal(selectVoice([nepali,hindi,local]),local)
  assert.equal(selectVoice([hindi]),hindi)
  assert.equal(selectVoice([{lang:'en-US'}]),undefined)

  const output = [], synth = new EventTarget()
  let voices = [], cancelled = 0, ready = 0, status
  synth.getVoices = () => voices
  synth.speak = cue => output.push(cue)
  synth.cancel = () => cancelled++
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }
  globalThis.window = {speechSynthesis:synth,SpeechSynthesisUtterance}
  const player = {x:0,y:0,z:0}, speaker = {id:1,x:2,y:2,z:-7}
  const camera = new PerspectiveCamera(56,1.7,0.1,300)
  camera.position.set(0,2,6)
  camera.updateMatrixWorld()
  const chatter = new Chatter(), speech = new ResidentSpeech()
  speech.prepare()
  speech.enable(s => status = s, () => { ready++; chatter.greetOnEnable() })
  chatter.update(1,[speaker],camera,player,0,false)
  speech.play(chatter.line)
  assert.equal(output.length,0)
  voices = [hindi,nepali]
  synth.dispatchEvent(new Event('voiceschanged'))
  synth.dispatchEvent(new Event('voiceschanged'))
  assert.equal(ready,1)
  assert.match(status,/Nepali/)
  const lines = [...greetings,...warnings]
  for (const line of lines) {
    speaker.id++
    assert.ok(chatter.update(13,[speaker],camera,player,warnings.includes(line)?15:0,false))
    const seq = chatter.sequence
    assert.equal(chatter.text,line.caption)
    assert.equal(chatter.line.spoken,line.spoken)
    speech.play(chatter.line)
    const cue = output.at(-1)
    assert.equal(cue.voice,nepali)
    assert.equal(cue.text,line.spoken)
    assert.ok(chatter.update(1/60,[speaker],camera,player,0,false))
    assert.equal(chatter.sequence,seq)
    cue.onend()
  }
  assert.equal(output.length,lines.length)
  assert.equal(cancelled,0)
  speech.play(greetings[0])
  speech.stop()
  speech.stop()
  assert.equal(cancelled,1)
  speech.play(warnings[0])
  speech.dispose()
  assert.equal(cancelled,2)
  speech.play(greetings[0])
  assert.equal(output.length,lines.length+2)
  console.log('Passed voice selection, late voice loading, all eight cues, cooldowns and cancellation')
} finally {
  delete globalThis.window
  delete globalThis.SpeechSynthesisUtterance
  await server.close()
}
