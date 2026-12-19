import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { generate } from '../lib/speech.js'

test('provider to WAV, exact input and safe failure', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'native-tts-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const text = '欢迎使用 TTS，准备好了吗？'
  const args = { text, output: '提问.wav' }
  const signal = new AbortController().signal
  let calls = 0
  const provider = {
    info: { id: 'deepseek-tts', audio: { encoding: 'pcm-s16le', sampleRate: 24000 }, voices: ['stella'], maxCharacters: 5000 },
    async *synthesize(input, s) {
      calls++
      assert.deepEqual(input, { text, voice: 'stella' })
      assert.equal(s, signal)
      yield Uint8Array.of(1)
      yield Uint8Array.of(2,3,4)
    },
  }
  const svc = { resolve: input => ({ ...input, provider }) }
  const run = (a = args, s = signal) => generate(svc, dir, a, s)
  const result = await run()
  const b = await readFile(result.path)
  assert.equal(b.toString('ascii',0,4), 'RIFF')
  assert.equal(b.readUInt32LE(24), 24000)
  assert.equal(b.readUInt32LE(40), 4)
  assert.deepEqual([...b.subarray(44)], [1,2,3,4])
  await assert.rejects(run(), /exists/)
  for (const output of ['../a.wav', 'C:\\x.wav', 'x.mp3', 'NUL.wav'])
    await assert.rejects(run({ text, output }), /filename/)
  await assert.rejects(run(args, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(calls, 1)
  provider.synthesize = async function* () { yield Uint8Array.of(1) }
  await assert.rejects(run({text}), /incomplete/)
  provider.synthesize = async function* () { throw new Error('offline') }
  await assert.rejects(run({text}), /offline/)
  assert.deepEqual(await readdir(dir), [args.output])
})
