import { readFileSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { parseArgs } from 'node:util'
import { parse } from 'yaml'

type Change = { path: string; before: string; after: string }

type ManagerOptions = {
  root: string
  write: boolean
  skipCooldown: boolean
}

type Manager = (options: ManagerOptions) => Promise<Change[]>

// Release ages share pnpm's `minimumReleaseAge` (minutes) so that Node,
// Docker images and GitHub Actions follow the same cooldown as npm packages.
function releaseCutoff(options: {
  root: string
  skipCooldown: boolean
  now?: number
}): number {
  const workspace = parse(
    readFileSync(join(options.root, 'pnpm-workspace.yaml'), 'utf8'),
  ) as { minimumReleaseAge?: unknown } | null
  const age = workspace?.minimumReleaseAge
  if (typeof age !== 'number' || !Number.isFinite(age) || age < 0) {
    throw new Error(
      'pnpm-workspace.yaml must specify a non-negative minimumReleaseAge',
    )
  }
  return (options.now ?? Date.now()) - (options.skipCooldown ? 0 : age * 60_000)
}

// Compare numeric dotted versions (optionally prefixed with `v`).
function compareVersions(left: string, right: string): number {
  const a = left.replace(/^v/, '').split('.').map(Number)
  const b = right.replace(/^v/, '').split('.').map(Number)
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] ?? 0) - (b[index] ?? 0)
    if (difference !== 0) {
      return difference
    }
  }
  return 0
}

async function request(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(30_000),
  })
  if (!response.ok) {
    throw new Error(`${url}: HTTP ${response.status}`)
  }
  return response
}

// Apply all changes, or none: restore originals if any write fails.
function writeChanges(changes: Change[]): void {
  try {
    for (const change of changes) {
      writeFileSync(change.path, change.after)
    }
  } catch (error) {
    for (const change of changes) {
      writeFileSync(change.path, change.before)
    }
    throw error
  }
}

async function runCli(name: string, manager: Manager): Promise<void> {
  const usage = `Usage: ${name} <update|check> [--skip-cooldown]`
  try {
    const { values, positionals } = parseArgs({
      args: process.argv.slice(2),
      options: {
        help: { type: 'boolean', short: 'h' },
        'skip-cooldown': { type: 'boolean' },
      },
      allowPositionals: true,
    })
    const [command, ...rest] = positionals
    if (values.help || command === undefined) {
      console.info(usage)
      return
    }
    if ((command !== 'update' && command !== 'check') || rest.length > 0) {
      throw new Error(usage)
    }
    const root = process.cwd()
    const write = command === 'update'
    const changes = await manager({
      root,
      write,
      skipCooldown: values['skip-cooldown'] ?? false,
    })
    if (write) {
      writeChanges(changes)
    }
    for (const change of changes) {
      console.info(
        `${write ? 'Updated' : 'Would update'} ${relative(root, change.path)}`,
      )
      const before = change.before.split('\n')
      const after = change.after.split('\n')
      for (let index = 0; index < before.length; index++) {
        if (before[index] !== after[index]) {
          console.info(`- ${before[index]}\n+ ${after[index]}`)
        }
      }
    }
    console.info(
      `${name}: ${changes.length} file(s) ${write ? 'updated' : 'need updating'}`,
    )
    if (!write && changes.length > 0) {
      process.exitCode = 1
    }
  } catch (error) {
    console.error(
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
  }
}

export type { Change, ManagerOptions }

export { compareVersions, releaseCutoff, request, runCli }
