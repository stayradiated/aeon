#!/usr/bin/env node

// Update `.node-version` (used by CI and the Dockerfile's node image) to the
// newest stable Node.js release, including major upgrades.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Change, ManagerOptions } from './shared.ts'

import { compareVersions, releaseCutoff, request, runCli } from './shared.ts'

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/

async function manageNodeVersion(options: ManagerOptions): Promise<Change[]> {
  const path = join(options.root, '.node-version')
  const before = readFileSync(path, 'utf8')
  const current = before.trim()
  if (!stableVersion.test(current)) {
    throw new Error('.node-version must pin an exact x.y.z version')
  }
  const cutoff = releaseCutoff(options)

  const releases: unknown = await (
    await request('https://nodejs.org/dist/index.json')
  ).json()
  if (!Array.isArray(releases)) {
    throw new Error('Invalid Node release index')
  }
  const selected = releases
    .flatMap((release: { version?: unknown; date?: unknown }) => {
      if (
        typeof release?.version !== 'string' ||
        typeof release.date !== 'string'
      ) {
        return []
      }
      const version = release.version.replace(/^v/, '')
      // Node only publishes a date: treat it as the end of that UTC day so the
      // cooldown is never shortened.
      const published = Date.parse(`${release.date}T23:59:59Z`)
      return stableVersion.test(version) &&
        Number.isFinite(published) &&
        published <= cutoff
        ? [version]
        : []
    })
    .sort(compareVersions)
    .at(-1)
  if (!selected) {
    throw new Error('No stable Node release meets minimumReleaseAge')
  }
  // Never downgrade a pin that is still inside its cooldown.
  if (compareVersions(selected, current) <= 0) {
    return []
  }
  return [{ path, before, after: `${selected}\n` }]
}

await runCli('node-version', manageNodeVersion)
