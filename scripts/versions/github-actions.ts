#!/usr/bin/env node

// Update SHA-pinned GitHub Actions in .github/workflows to their newest stable
// release (including major upgrades), keeping the `# vX.Y.Z` comment in sync.
// Also updates the tool version installed by `extractions/setup-crate`.
//
// Authenticates with GH_TOKEN, GITHUB_TOKEN or `gh auth token` to avoid
// GitHub's unauthenticated rate limit.

import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Scalar } from 'yaml'
import { isMap, isScalar, parseDocument, visit } from 'yaml'

import type { Change, ManagerOptions } from './shared.ts'

import { compareVersions, releaseCutoff, runCli } from './shared.ts'

type Replacement = { start: number; end: number; text: string }
type ActionReference = {
  kind: 'action'
  repository: string
  path: string
  version: string
  start: number
  end: number
  quote: string
  commentStart?: number
  commentEnd?: number
}
type ToolReference = {
  kind: 'tool'
  repository: string
  version: string
  start: number
  end: number
  quote: string
}
type Reference = ActionReference | ToolReference
type Release = { tag: string; published: number; sha?: string }

const stable = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const sha = /^[a-f0-9]{40}$/

function quoteOf(raw: string): string {
  return raw.startsWith('"') ? '"' : raw.startsWith("'") ? "'" : ''
}

function references(contents: string, file: string): Reference[] {
  const document = parseDocument(contents)
  if (document.errors.length > 0) {
    throw new Error(`${file}: ${document.errors[0]?.message}`)
  }
  const result: Reference[] = []
  visit(document, {
    Pair(_key, pair, ancestors) {
      if (!isScalar(pair.key) || pair.key.value !== 'uses') {
        return
      }
      const value = pair.value
      if (!isScalar(value) || typeof value.value !== 'string' || !value.range) {
        throw new Error(`${file}: unsupported non-string uses reference`)
      }
      if (value.value.startsWith('./')) {
        return
      }
      const match = value.value.match(
        /^([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)((?:\/[A-Za-z0-9_./-]+)?)@([^\s@]+)$/,
      )
      if (!match?.[1] || !match[3]) {
        throw new Error(`${file}: unsupported uses reference ${value.value}`)
      }
      const [start, end] = value.range
      const lineEnd = contents.indexOf('\n', end)
      const tail = contents.slice(end, lineEnd < 0 ? contents.length : lineEnd)
      const comment = tail.match(/^[ \t]+#[ \t]*(v?\d+\.\d+\.\d+)(?=\s|$)/)
      const ref = match[3]
      const version = sha.test(ref) ? comment?.[1] : ref
      if (!version || !stable.test(version)) {
        throw new Error(
          `${file}: unsupported pin ${value.value}; use a stable x.y.z tag or full SHA with a "# vX.Y.Z" comment`,
        )
      }
      const commentStart = comment?.[1]
        ? end + comment[0].lastIndexOf(comment[1])
        : undefined
      result.push({
        kind: 'action',
        repository: match[1],
        path: match[2] ?? '',
        version,
        start,
        end,
        quote: quoteOf(contents.slice(start, end)),
        commentStart,
        commentEnd:
          commentStart === undefined
            ? undefined
            : commentStart + (comment?.[1]?.length ?? 0),
      })

      // extractions/setup-crate installs `owner/name` at `with.version`.
      const step = ancestors.at(-1)
      if (match[1] === 'extractions/setup-crate' && isMap(step)) {
        const inputs = step.get('with', true)
        if (!isMap(inputs)) {
          return
        }
        const owner = inputs.get('owner')
        const name = inputs.get('name')
        const tool = inputs.get('version', true) as Scalar | undefined
        if (
          typeof owner === 'string' &&
          typeof name === 'string' &&
          isScalar(tool) &&
          tool.range &&
          stable.test(String(tool.value))
        ) {
          result.push({
            kind: 'tool',
            repository: `${owner}/${name}`,
            version: String(tool.value),
            start: tool.range[0],
            end: tool.range[1],
            quote: quoteOf(contents.slice(tool.range[0], tool.range[1])),
          })
        }
      }
    },
  })
  return result
}

function githubToken(): string | undefined {
  const token = process.env.GH_TOKEN ?? process.env.GITHUB_TOKEN
  if (token) {
    return token
  }
  const result = spawnSync('gh', ['auth', 'token'], { encoding: 'utf8' })
  return (result.status === 0 && result.stdout.trim()) || undefined
}

function createGithubClient(token: string | undefined) {
  async function request(url: string): Promise<Response> {
    // Never send credentials anywhere other than the GitHub API.
    if (new URL(url).origin !== 'https://api.github.com') {
      throw new Error(`Invalid GitHub API URL: ${url}`)
    }
    const response = await fetch(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      const hint =
        response.status === 403 || response.status === 429
          ? ' (rate limited? set GH_TOKEN)'
          : ''
      throw new Error(`${url}: HTTP ${response.status}${hint}`)
    }
    return response
  }

  async function paginate<T>(url: string): Promise<T[]> {
    const result: T[] = []
    const visited = new Set<string>()
    let next: string | undefined = url
    while (next) {
      if (visited.has(next)) {
        throw new Error('Repeated GitHub pagination URL')
      }
      visited.add(next)
      const response = await request(next)
      const payload: unknown = await response.json()
      if (!Array.isArray(payload)) {
        throw new Error(`Invalid GitHub response for ${next}`)
      }
      result.push(...(payload as T[]))
      next = response.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1]
    }
    return result
  }

  const releaseCache = new Map<string, Release[]>()
  async function releases(repository: string): Promise<Release[]> {
    const cached = releaseCache.get(repository)
    if (cached) {
      return cached
    }
    const result: Release[] = (
      await paginate<{
        tag_name?: unknown
        draft?: unknown
        prerelease?: unknown
        published_at?: unknown
      }>(`https://api.github.com/repos/${repository}/releases?per_page=100`)
    ).flatMap((release) =>
      typeof release?.tag_name === 'string' &&
      stable.test(release.tag_name) &&
      release.draft === false &&
      release.prerelease === false &&
      typeof release.published_at === 'string'
        ? [
            {
              tag: release.tag_name,
              published: Date.parse(release.published_at),
            },
          ]
        : [],
    )
    // Some actions only publish tags. GitHub has no tag publication date, so
    // fall back to the tagged commit's date as a (weaker) age proxy.
    if (result.length === 0) {
      const tags = (
        await paginate<{ name?: unknown }>(
          `https://api.github.com/repos/${repository}/tags?per_page=100`,
        )
      )
        .flatMap((tag) =>
          typeof tag?.name === 'string' && stable.test(tag.name)
            ? [tag.name]
            : [],
        )
        .sort((a, b) => compareVersions(b, a))
      for (const tag of tags.slice(0, 20)) {
        const payload = (await (
          await request(
            `https://api.github.com/repos/${repository}/commits/${encodeURIComponent(tag)}`,
          )
        ).json()) as {
          sha?: string
          commit?: { committer?: { date?: string } }
        }
        if (payload.sha && sha.test(payload.sha)) {
          result.push({
            tag,
            published: Date.parse(payload.commit?.committer?.date ?? ''),
            sha: payload.sha,
          })
        }
      }
    }
    releaseCache.set(repository, result)
    return result
  }

  const commitCache = new Map<string, string>()
  async function commit(repository: string, release: Release): Promise<string> {
    if (release.sha) {
      return release.sha
    }
    const key = `${repository}@${release.tag}`
    const cached = commitCache.get(key)
    if (cached) {
      return cached
    }
    const base = `https://api.github.com/repos/${repository}`
    type GitObject = { object?: { type?: string; sha?: string } }
    let { object } = (await (
      await request(`${base}/git/ref/tags/${encodeURIComponent(release.tag)}`)
    ).json()) as GitObject
    // Peel annotated tags down to the commit they point at.
    for (let depth = 0; object?.type === 'tag' && object.sha; depth++) {
      if (depth > 10 || !sha.test(object.sha)) {
        throw new Error(`Cannot resolve annotated tag ${key}`)
      }
      ;({ object } = (await (
        await request(`${base}/git/tags/${object.sha}`)
      ).json()) as GitObject)
    }
    if (object?.type !== 'commit' || !object.sha || !sha.test(object.sha)) {
      throw new Error(`Tag does not resolve to a commit: ${key}`)
    }
    commitCache.set(key, object.sha)
    return object.sha
  }

  return { releases, commit }
}

async function manageGithubActions(options: ManagerOptions): Promise<Change[]> {
  const cutoff = releaseCutoff(options)
  const github = createGithubClient(githubToken())
  const directory = join(options.root, '.github/workflows')
  const inputs = (existsSync(directory) ? readdirSync(directory) : [])
    .filter((name) => /\.ya?ml$/.test(name))
    .sort()
    .map((name) => {
      const path = join(directory, name)
      const before = readFileSync(path, 'utf8')
      return { path, before, references: references(before, path) }
    })

  const changes: Change[] = []
  for (const { path, before, references } of inputs) {
    const replacements: Replacement[] = []
    for (const ref of references) {
      const selected = (await github.releases(ref.repository))
        .filter(
          (release) =>
            Number.isFinite(release.published) && release.published <= cutoff,
        )
        .sort((a, b) => compareVersions(a.tag, b.tag))
        .at(-1)
      if (!selected) {
        throw new Error(`No eligible stable release for ${ref.repository}`)
      }
      // Never downgrade a pin that is still inside its cooldown.
      if (compareVersions(selected.tag, ref.version) < 0) {
        continue
      }
      if (ref.kind === 'tool') {
        // Keep the existing `v` convention of the version input.
        const bare = selected.tag.replace(/^v/, '')
        const version = ref.version.startsWith('v') ? `v${bare}` : bare
        replacements.push({
          start: ref.start,
          end: ref.end,
          text: `${ref.quote}${version}${ref.quote}`,
        })
        continue
      }
      const pinned = `${ref.repository}${ref.path}@${await github.commit(ref.repository, selected)}`
      const hasComment =
        ref.commentStart !== undefined && ref.commentEnd !== undefined
      replacements.push({
        start: ref.start,
        end: ref.end,
        text: `${ref.quote}${pinned}${ref.quote}${hasComment ? '' : ` # ${selected.tag}`}`,
      })
      if (ref.commentStart !== undefined && ref.commentEnd !== undefined) {
        replacements.push({
          start: ref.commentStart,
          end: ref.commentEnd,
          text: selected.tag,
        })
      }
    }
    let after = before
    for (const replacement of replacements.sort((a, b) => b.start - a.start)) {
      after =
        after.slice(0, replacement.start) +
        replacement.text +
        after.slice(replacement.end)
    }
    if (after !== before) {
      changes.push({ path, before, after })
    }
  }
  return changes
}

await runCli('github-actions-version', manageGithubActions)
