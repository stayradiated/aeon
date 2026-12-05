#!/usr/bin/env node

// Update Docker Hub image tags in the Dockerfile, docker-compose.yml and
// GitHub workflows (service/container images).
//
// - `node` images follow `.node-version`, keeping their variant suffix
//   (e.g. `-alpine`).
// - Other images move to the newest tag in the same major version with the same
//   suffix and precision (e.g. `19.0-trixie` -> `19.1-trixie`). Major upgrades
//   (e.g. PostgreSQL 19 -> 20) need data migrations, so they stay manual.
// - Digest-pinned images are re-pinned to the selected tag's digest.

import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isScalar, parseDocument, visit } from 'yaml'

import type { Change, ManagerOptions } from './shared.ts'

import { compareVersions, releaseCutoff, request, runCli } from './shared.ts'

type Reference = {
  image: string // as written, without tag/digest
  repository: string // Docker Hub repository, e.g. library/node
  prefix: string // `v` or ``
  version: string // e.g. 26.13.1
  suffix: string // e.g. -alpine
  digest?: string
  start: number
  end: number
}
type Tag = { name: string; tag_last_pushed?: string }

const digestPattern = /^sha256:[a-f0-9]{64}$/
const tagPattern =
  /^(v?)((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){0,2})(-[a-z0-9][a-z0-9._-]*)?$/

function parseReference(value: string, start: number, file: string): Reference {
  const match = value.match(
    /^([^@\s]+):([^/:@\s]+)(?:@(sha256:[a-f0-9]{64}))?$/,
  )
  const tag = match?.[2]?.match(tagPattern)
  if (!match?.[1] || !tag?.[2]) {
    throw new Error(
      `${file}: unsupported image ${value}; expected a numeric tag such as 1.2.3 or 1.2-suffix`,
    )
  }
  const name = match[1]
  const repository = name.replace(/^(?:docker\.io|index\.docker\.io)\//, '')
  const parts = repository.split('/')
  if (
    parts.length > 2 ||
    (parts.length === 2 && /[.:]/.test(parts[0] ?? '')) ||
    parts.some((part) => !/^[a-z0-9]+(?:[._-][a-z0-9]+)*$/.test(part))
  ) {
    throw new Error(`${file}: only Docker Hub images are supported (${value})`)
  }
  return {
    image: name,
    repository: parts.length === 1 ? `library/${repository}` : repository,
    prefix: tag[1] ?? '',
    version: tag[2],
    suffix: tag[3] ?? '',
    digest: match[3],
    start,
    end: start + value.length,
  }
}

function dockerfileReferences(contents: string, file: string): Reference[] {
  const stages = new Set<string>()
  const result: Reference[] = []
  const from =
    /^([ \t]*FROM[ \t]+(?:--platform=\S+[ \t]+)?)(\S+)(?:[ \t]+AS[ \t]+(\S+))?/gim
  for (const match of contents.matchAll(from)) {
    const image = match[2]
    if (
      image &&
      image.toLowerCase() !== 'scratch' &&
      !stages.has(image.toLowerCase())
    ) {
      result.push(
        parseReference(image, match.index + (match[1]?.length ?? 0), file),
      )
    }
    if (match[3]) {
      stages.add(match[3].toLowerCase())
    }
  }
  return result
}

function yamlReferences(contents: string, file: string): Reference[] {
  const document = parseDocument(contents)
  if (document.errors.length > 0) {
    throw new Error(`${file}: ${document.errors[0]?.message}`)
  }
  const result: Reference[] = []
  visit(document, {
    Pair(_key, pair) {
      if (!isScalar(pair.key) || pair.key.value !== 'image') {
        return
      }
      const value = pair.value
      if (!isScalar(value) || typeof value.value !== 'string' || !value.range) {
        return
      }
      // Skip interpolated images (${{ ... }} or ${VAR}); they are not pins.
      if (value.value.includes('$')) {
        return
      }
      const raw = contents.slice(value.range[0], value.range[1])
      const offset = raw.startsWith('"') || raw.startsWith("'") ? 1 : 0
      result.push(parseReference(value.value, value.range[0] + offset, file))
    },
  })
  return result
}

function files(root: string): Array<{ path: string; yaml: boolean }> {
  const workflows = join(root, '.github/workflows')
  return [
    { path: join(root, 'Dockerfile'), yaml: false },
    { path: join(root, 'docker-compose.yml'), yaml: true },
    ...(existsSync(workflows) ? readdirSync(workflows) : [])
      .filter((name) => /\.ya?ml$/.test(name))
      .sort()
      .map((name) => ({ path: join(workflows, name), yaml: true })),
  ].filter(({ path }) => existsSync(path))
}

const tagCache = new Map<string, Tag[]>()
async function listTags(repository: string, filter: string): Promise<Tag[]> {
  const key = `${repository}?${filter}`
  const cached = tagCache.get(key)
  if (cached) {
    return cached
  }
  const result: Tag[] = []
  const visited = new Set<string>()
  let next: string | undefined =
    `https://hub.docker.com/v2/repositories/${repository}/tags?page_size=100&name=${encodeURIComponent(filter)}`
  while (next) {
    if (
      new URL(next).origin !== 'https://hub.docker.com' ||
      visited.has(next)
    ) {
      throw new Error(`Invalid Docker Hub pagination URL: ${next}`)
    }
    visited.add(next)
    const payload = (await (await request(next)).json()) as {
      results?: Tag[]
      next?: string | null
    }
    if (!Array.isArray(payload.results)) {
      throw new Error(`Invalid Docker Hub tags for ${repository}`)
    }
    result.push(...payload.results)
    next = payload.next ?? undefined
  }
  tagCache.set(key, result)
  return result
}

const digestCache = new Map<string, string>()
async function manifestDigest(
  repository: string,
  tag: string,
): Promise<string> {
  const key = `${repository}:${tag}`
  const cached = digestCache.get(key)
  if (cached) {
    return cached
  }
  const { token } = (await (
    await request(
      `https://auth.docker.io/token?service=registry.docker.io&scope=${encodeURIComponent(`repository:${repository}:pull`)}`,
    )
  ).json()) as { token?: string }
  if (!token) {
    throw new Error('Docker Hub did not return a pull token')
  }
  const response = await fetch(
    `https://registry-1.docker.io/v2/${repository}/manifests/${tag}`,
    {
      method: 'HEAD',
      headers: {
        Authorization: `Bearer ${token}`,
        // Resolve the multi-platform index, not this machine's architecture.
        Accept: [
          'application/vnd.oci.image.index.v1+json',
          'application/vnd.docker.distribution.manifest.list.v2+json',
          'application/vnd.oci.image.manifest.v1+json',
          'application/vnd.docker.distribution.manifest.v2+json',
        ].join(', '),
      },
      signal: AbortSignal.timeout(30_000),
    },
  )
  if (response.status === 404) {
    throw new Error(`${key} is not published on Docker Hub (yet)`)
  }
  if (!response.ok) {
    throw new Error(`${key}: HTTP ${response.status}`)
  }
  const digest = response.headers.get('docker-content-digest')
  if (!digest || !digestPattern.test(digest)) {
    throw new Error(`Invalid manifest digest for ${key}`)
  }
  digestCache.set(key, digest)
  return digest
}

async function selectTag(ref: Reference, cutoff: number, nodeVersion: string) {
  if (ref.repository === 'library/node') {
    return `${ref.prefix}${nodeVersion}${ref.suffix}`
  }
  const major = ref.version.split('.')[0]
  const precision = ref.version.split('.').length
  const candidates = (await listTags(ref.repository, `${ref.prefix}${major}`))
    .flatMap((tag) => {
      const match = tag.name?.match(tagPattern)
      const pushed = Date.parse(tag.tag_last_pushed ?? '')
      if (
        !match?.[2] ||
        (match[1] ?? '') !== ref.prefix ||
        (match[3] ?? '') !== ref.suffix ||
        match[2].split('.')[0] !== major ||
        match[2].split('.').length !== precision ||
        !Number.isFinite(pushed) ||
        pushed > cutoff
      ) {
        return []
      }
      return [match[2]]
    })
    .sort(compareVersions)
  const selected = candidates.at(-1)
  // Never downgrade a pin that is still inside its cooldown.
  if (!selected || compareVersions(selected, ref.version) < 0) {
    return `${ref.prefix}${ref.version}${ref.suffix}`
  }
  return `${ref.prefix}${selected}${ref.suffix}`
}

async function manageDockerVersions(
  options: ManagerOptions,
): Promise<Change[]> {
  const cutoff = releaseCutoff(options)
  const nodeVersion = readFileSync(
    join(options.root, '.node-version'),
    'utf8',
  ).trim()
  // Parse every file before making requests, and resolve every change before
  // writing anything.
  const inputs = files(options.root).map(({ path, yaml }) => {
    const before = readFileSync(path, 'utf8')
    const references = yaml
      ? yamlReferences(before, path)
      : dockerfileReferences(before, path)
    return { path, before, references }
  })
  const changes: Change[] = []
  for (const { path, before, references } of inputs) {
    let after = before
    for (const ref of [...references].sort((a, b) => b.start - a.start)) {
      const tag = await selectTag(ref, cutoff, nodeVersion)
      const digest = ref.digest
        ? await manifestDigest(ref.repository, tag)
        : undefined
      const image = `${ref.image}:${tag}${digest ? `@${digest}` : ''}`
      after = after.slice(0, ref.start) + image + after.slice(ref.end)
    }
    if (after !== before) {
      changes.push({ path, before, after })
    }
  }
  return changes
}

await runCli('docker-version', manageDockerVersions)
