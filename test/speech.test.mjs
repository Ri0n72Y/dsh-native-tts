import test from 'node:test'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { apply } from '../lib/index.js'

function setup() {
  const state = { calls: 0, mode: 'workspace-write', files: new Map(), rate: 16000 }
  const ctx = {
    tools: { register(tool) { state.tool = tool } },
    workingDirectory: { ensure: async () => resolve('.') },
    sandboxPolicy: { resolve: () => ({ mode: state.mode }) },
    fs: {
      lstat: async path => state.files.get(path),
      resolve: async path => path,
      async writeBytes(path, bytes, intent, signal, policy) {
        assert.equal(intent.kind, 'createIfAbsent')
        assert.equal(policy.mode, 'workspace-write')
        signal.throwIfAborted()
        if (state.files.has(path)) throw Error('exists')
        state.files.set(path, bytes)
      },
    },
    textToSpeech: {
      resolve(input) {
        return { ...input, provider: { info: { id: 'deepseek-tts', voices: ['stella'], maxCharacters: 5000,
          audio: { encoding: 'pcm-s16le', sampleRate: state.rate } } } }
      },
      async *synthesize(spec) {
        state.calls++
        assert.equal(spec.voice, 'stella')
        assert.equal(spec.text, '欢迎使用 TTS。')
        yield Uint8Array.of(1)
        yield new Uint8Array(95999)
        state.after?.()
      },
    },
  }
  state.service = ctx.textToSpeech
  apply(ctx)
  state.run = (output = '示例.wav', signal = new AbortController().signal) =>
    state.tool.execute({ text: '欢迎使用 TTS。', output }, { agent: { session: {} }, signal })
  return state
}

test('WAV growth, session policy and variable rate', async () => {
  const s = setup()
  assert.equal(s.tool.name, 'generate_speech')
  for (const rate of [16000, 24000]) {
    s.rate = rate
    const r = JSON.parse(await s.run(rate + '.wav'))
    const b = s.files.get(r.path)
    assert.equal(b.toString('ascii', 0, 4), 'RIFF')
    assert.equal(b.readUInt32LE(24), rate)
    assert.equal(b.readUInt32LE(40), 96000)
    assert.equal(b[44], 1)
    assert.equal(r.seconds, 48000 / rate)
    await assert.rejects(s.run(rate + '.wav'), /exists/)
  }
  assert.equal(s.calls, 2)
})
test('reject before cloud request or publication', async () => {
  const s = setup()
  for (const name of ['../a.wav','NUL.wav','x.mp3','C:\\x.wav'])
    await assert.rejects(s.run(name), /filename/)
  await assert.rejects(s.run(undefined, AbortSignal.abort()), {name:'AbortError'})
  s.mode = 'read-only'
  await assert.rejects(s.run(), /permit/)
  assert.equal(s.calls, 0)
  s.mode = 'workspace-write'
  s.after = () => { s.mode = 'read-only' }
  await assert.rejects(s.run(), /permit/)
  assert.equal(s.files.size, 0)
})
test('broken streams publish nothing', async () => {
  const s = setup()
  s.service.synthesize = async function* () { yield Uint8Array.of(1) }
  await assert.rejects(s.run(), /incomplete/)
  s.service.synthesize = async function* () { throw Error('offline') }
  await assert.rejects(s.run(), /offline/)
  assert.equal(s.files.size, 0)
})

test('forward voice to DSH and propagate its validation errors before synthesis', async () => {
  const s = setup()
  s.service.resolve = ({ voice }) => {
    assert.equal(voice, 'unknown')
    throw new Error('DSH rejected voice')
  }
  await assert.rejects(s.tool.execute({ text: 'hello', voice: 'unknown' },
    { agent: { session: {} }, signal: new AbortController().signal }), /DSH rejected voice/)
  assert.equal(s.calls, 0)
  assert.equal(s.files.size, 0)
})
