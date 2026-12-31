import test from 'node:test'
import assert from 'node:assert/strict'
import semver from 'semver'
import manifest from '../package.json' with { type: 'json' }

test('DSH engine range includes both supported release candidates', () => {
  const supports = version => semver.satisfies(version, manifest.engines.dsh, { includePrerelease: true })
  for (const version of ['0.3.0-rc.4', '0.3.0', '0.4.0-rc.1', '0.4.0-rc.2'])
    assert.ok(supports(version), version)
  for (const version of ['0.3.0-rc.3', '0.4.0-rc.3', '0.4.0'])
    assert.ok(!supports(version), version)
})
