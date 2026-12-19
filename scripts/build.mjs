import { stripTypeScriptTypes } from 'node:module'
import { readFile, mkdir, writeFile } from 'node:fs/promises'
await mkdir('lib', { recursive: true })
for (const file of ['index', 'speech']) {
  const source = await readFile('src/' + file + '.ts', 'utf8')
  await writeFile('lib/' + file + '.js', stripTypeScriptTypes(source))
}
