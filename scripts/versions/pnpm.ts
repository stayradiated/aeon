#!/usr/bin/env node

// Update the `packageManager` pnpm pin in package.json to the newest stable,
// non-deprecated pnpm release, and keep the Dockerfile's
// `npm install --global pnpm@x.y.z` in sync with it.

import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type { Change, ManagerOptions } from './shared.ts'

import { compareVersions, releaseCutoff, request, runCli } from './shared.ts'

const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const dockerPin =
  /(npm[ \t]+install[ \t]+(?:--global|-g)[ \t]+pnpm)(@[^\s\\;&|]+)?/g

async function managePnpmVersion(options: ManagerOptions): Promise<Change[]> {
  const cutoff = releaseCutoff(options)
  const manifestPath = join(options.root, 'package.json')
  const manifestBefore = readFileSync(manifestPath, 'utf8')
  const manifest = JSON.parse(manifestBefore) as { packageManager?: string }
  const current = manifest.packageManager?.match(/^pnpm@([^+]+)/)?.[1]
  if (!current || !stableVersion.test(current)) {
    throw new Error('package.json packageManager must pin pnpm@x.y.z')
  }

  const metadata = (await (
    await request('https://registry.npmjs.org/pnpm')
  ).json()) as {
    versions?: Record<string, { deprecated?: string }>
    time?: Record<string, string>
  }
  const selected = Object.keys(metadata.versions ?? {})
    .filter((version) => {
      const published = Date.parse(metadata.time?.[version] ?? '')
      return (
        stableVersion.test(version) &&
        !metadata.versions?.[version]?.deprecated &&
        Number.isFinite(published) &&
        published <= cutoff
      )
    })
    .sort(compareVersions)
    .at(-1)
  if (!selected) {
    throw new Error('No stable pnpm release meets minimumReleaseAge')
  }
  // Never downgrade a pin that is still inside its cooldown.
  const version = compareVersions(selected, current) < 0 ? current : selected

  const changes: Change[] = []
  if (version !== current) {
    // Replace the string in place to preserve the manifest's formatting.
    const after = manifestBefore.replace(
      /("packageManager":\s*")pnpm@[^"]+"/,
      `$1pnpm@${version}"`,
    )
    changes.push({ path: manifestPath, before: manifestBefore, after })
  }
  const dockerfilePath = join(options.root, 'Dockerfile')
  const dockerfileBefore = readFileSync(dockerfilePath, 'utf8')
  const dockerfileAfter = dockerfileBefore.replace(
    dockerPin,
    (_match, command: string) => `${command}@${version}`,
  )
  if (dockerfileAfter !== dockerfileBefore) {
    changes.push({
      path: dockerfilePath,
      before: dockerfileBefore,
      after: dockerfileAfter,
    })
  }
  return changes
}

await runCli('pnpm-version', managePnpmVersion)
