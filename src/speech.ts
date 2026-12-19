import { join, isAbsolute } from 'node:path'
import { open, unlink, lstat } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-text-to-speech'

function wav(pcm: Buffer, rate: number) {
  if (!pcm.length || pcm.length % 2) throw new Error('Empty or incomplete PCM')
  const h = Buffer.alloc(44)
  h.write('RIFF')
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24)
  h.writeUInt32LE(rate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}

export async function generate(service: Context['textToSpeech'], cwd: string,
  { text, voice = 'stella', output = 'speech-' + randomUUID() + '.wav' }:
  { text: string; voice?: string; output?: string }, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!text.trim()) throw new Error('Empty speech text')
  if (!isAbsolute(cwd) || !/^[^<>:"/\\|?*\x00-\x1f]+\.wav$/iu.test(output)
    || /^(con|prn|aux|nul|com[0-9]|lpt[0-9]) *\./i.test(output))
    throw new Error('Expected a simple WAV filename in the local workspace')
  const path = join(cwd, output)
  const exists = await lstat(path).catch(e => { if (e.code !== 'ENOENT') throw e })
  if (exists) throw new Error('Output already exists')
  const spec = service.resolve({ text, voice })
  const { id, audio, voices, maxCharacters } = spec.provider.info
  if (id !== 'deepseek-tts' || audio.encoding !== 'pcm-s16le' || audio.sampleRate !== 24000)
    throw new Error('Enable the built-in deepseek-tts PCM provider')
  if (!voices.includes(voice) || spec.voice !== voice || text.length > maxCharacters)
    throw new Error('Unsupported voice or text length')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const part of spec.provider.synthesize({ text, voice }, signal)) {
    signal.throwIfAborted()
    size += part.length
    if (size > 64 * 1024 * 1024) throw new Error('PCM exceeds 64 MiB')
    chunks.push(Buffer.from(part))
  }
  signal.throwIfAborted()
  const bytes = wav(Buffer.concat(chunks), audio.sampleRate)
  const file = await open(path, 'wx', 0o600)
  try {
    try { await file.writeFile(bytes, { signal }) } finally { await file.close() }
  } catch (error) {
    await unlink(path).catch(() => {})
    throw error
  }
  return { path, voice, seconds: size / 48000, bytes: bytes.length }
}
