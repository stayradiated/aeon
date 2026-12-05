# Justfile for Rough.app
# Provide access to local Node module binaries, and makes just recipe commands
# behave more like script entries in Node.js package.json files:

export PATH := "./node_modules/.bin:" + env_var('PATH')

# Load environment variables from .env file

set dotenv-load

# Modules

mod dev
mod db

# Default recipe (shows help)
default:
    @just --list --list-submodules

# Update all dependencies (pnpm, Node, Docker images, GitHub Actions, npm packages)
update:
    just pnpm-version update
    just node-version update
    just docker-version update
    just github-actions-version update
    pnpm update --recursive --latest

# Update the pnpm packageManager pin and Dockerfile pnpm install (update|check)
pnpm-version *args:
    @node ./scripts/versions/pnpm.ts {{ args }}

# Update .node-version to the newest stable Node release (update|check)
node-version *args:
    @node ./scripts/versions/node.ts {{ args }}

# Update Docker image tags in Dockerfile, docker-compose and workflows (update|check)
docker-version *args:
    @node ./scripts/versions/docker.ts {{ args }}

# Update SHA-pinned GitHub Actions in workflows (update|check)
github-actions-version *args:
    @node ./scripts/versions/github-actions.ts {{ args }}

# Install dependencies
install:
    @echo "Installing dependencies..."
    pnpm install

# Sync SvelteKit files (public command for CI)
svelte-sync:
    svelte-kit sync

# Production build
build: svelte-sync
    vite build

# Preview production build
preview:
    vite preview

# TypeScript + Svelte checking
check *args: svelte-sync
    svelte-check --tsgo-experimental-api --tsconfig ./tsconfig.json {{ args }}
    node ./node_modules/@typescript/native/bin/tsc --noEmit --project src/service-worker

# Check code style with ESLint
fix:
    ./scripts/biome check --unsafe --write --colors=force .
    eslint --fix .
    just --unstable --fmt

lint:
    ./scripts/biome check --unsafe --colors=force .
    eslint .

# Find unused files and code
knip: svelte-sync
    knip

test *args:
    vitest {{ args }}

test-coverage:
    vitest --run --coverage
