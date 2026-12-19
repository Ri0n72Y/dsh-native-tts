import { join, isAbsolute } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-text-to-speech'

function writeHeader(h: Buffer, rate: number) {
  const size = h.length - 44
  if (!size || size % 2) throw new Error('Empty or incomplete PCM')
  h.write('RIFF')
  h.writeUInt32LE(36 + size, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(size, 40)
}

export async function generate(ctx: Pick<Context, 'textToSpeech' | 'fs'>, cwd: string,
  { text, voice = 'stella', output = 'speech-' + randomUUID() + '.wav' }:
  { text: string; voice?: string; output?: string }, signal: AbortSignal,
  policy: () => ReturnType<Context['sandboxPolicy']['resolve']>) {
  signal.throwIfAborted()
  if (!text.trim()) throw new Error('Empty speech text')
  if (!isAbsolute(cwd) || !/^[^<>:"/\\|?*\x00-\x1f]+\.wav$/iu.test(output)
    || /^(con|prn|aux|nul|com[0-9]|lpt[0-9]) *\./i.test(output))
    throw new Error('Expected a simple WAV filename in the local workspace')
  const path = join(cwd, output)
  function writable() {
    const current = policy()
    if (current.mode !== 'workspace-write' && current.mode !== 'danger-full-access')
      throw new Error('Session does not permit writes')
    return current
  }
  writable()
  if (await ctx.fs.lstat(path, { cwd }, signal)) throw new Error('Output already exists')
  const target = await ctx.fs.resolve(path, { cwd, signal })
  const spec = ctx.textToSpeech.resolve({ text, voice })
  const { id, audio, voices, maxCharacters } = spec.provider.info
  const rate = audio.sampleRate
  if (id !== 'deepseek-tts' || audio.encoding !== 'pcm-s16le' ||
      !Number.isSafeInteger(rate) || rate < 1 || rate > 0x7fffffff)
    throw new Error('Expected DeepSeek PCM16 mono audio')
  if (!voices.includes(voice) || spec.voice !== voice || text.length > maxCharacters)
    throw new Error('Unsupported voice or text length')

  // Keep one growing WAV buffer, including header space. No chunk list or final PCM copy.
  const limit = 64 * 1024 * 1024 + 44
  let bytes = Buffer.alloc(65536)
  let end = 44
  signal.throwIfAborted()
  for await (const part of ctx.textToSpeech.synthesize(spec, signal)) {
    signal.throwIfAborted()
    const next = end + part.length
    if (next > limit) throw new Error('PCM exceeds 64 MiB')
    if (next > bytes.length) {
      const grown = Buffer.alloc(Math.min(limit, Math.max(next, bytes.length * 2)))
      bytes.copy(grown, 0, 0, end)
      bytes = grown
    }
    bytes.set(part, end)
    end = next
  }
  signal.throwIfAborted()
  const data = bytes.subarray(0, end)
  writeHeader(data, rate)
  await ctx.fs.writeBytes(target, data, { kind: 'createIfAbsent' }, signal, writable())
  return { path, voice, seconds: (end - 44) / (2 * rate), bytes: end }
}
