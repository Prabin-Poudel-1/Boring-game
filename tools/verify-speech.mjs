import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const originalFetch = globalThis.fetch
try {
  const load = file => server.ssrLoadModule('/src/' + file + '.ts')
  const { ResidentSpeech } = await load('systems/audio/ResidentSpeech')
  const { voiceCues } = await load('systems/audio/voiceCues')
  const { greetings, lift, repaired, warnings, rideLines } = await load('gameplay/characters/lines')
  const cues = [...greetings, lift, repaired, ...warnings, ...Object.values(rideLines)]
  let downloads = 0, ready = 0, stops = 0, status
  const starts = []
  globalThis.fetch = async url => {
    downloads++
    assert.ok(statSync('public' + url).size < 600000)
    return new Response(new ArrayBuffer(2))
  }
  const ctx = {
    currentTime: 5,
    decodeAudioData: async () => ({}),
    createBufferSource: () => ({
      start: (...args) => starts.push(args), stop: () => stops++,
      connect: node => node, disconnect() {},
    }),
    createGain: () => ({
      gain: { setValueAtTime() {}, linearRampToValueAtTime() {} },
      connect() {}, disconnect() {},
    }),
  }
  const player = new ResidentSpeech()
  const enable = () => player.enable(ctx, s => status = s, () => ready++)
  const first = enable()
  player.dispose()
  await first
  assert.equal(ready, 0)
  await enable()
  assert.equal(downloads, 1)
  assert.equal(ready, 1)
  assert.match(status, /Nepali/)
  let end = 0
  for (const voice of ['woman','man']) {
    const slots = voiceCues[voice]
    assert.equal(Object.keys(slots).length, cues.length)
    for (const [offset,duration] of Object.values(slots)) {
      assert.ok(offset > end && duration > 0.5 && duration < 3.15)
      end = offset + duration
    }
    for (const cue of cues) {
      player.play(cue, voice)
      assert.deepEqual(starts.at(-1), [ctx.currentTime, ...slots[cue.id]])
    }
  }
  player.stop()
  player.stop()
  player.dispose()
  player.play(greetings[0], 'woman')
  assert.equal(starts.length, 38)
  assert.equal(stops, 38)
  globalThis.fetch = async () => new Response(null,{status:404})
  await new ResidentSpeech().enable(ctx, s => status = s, () => assert.fail())
  assert.match(status, /Captions only/)
  console.log('Passed 38 Nepali cues, shared download, interruption, mute and missing audio')
} finally {
  globalThis.fetch = originalFetch
  await server.close()
}
