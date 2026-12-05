# Agent notes

## Version control

- This repo uses [jj](https://jj-vcs.github.io/jj/) (colocated with git). Git
  will always report a detached HEAD; that is expected. Use `jj` for commits,
  bookmarks and pushes.

## Commits and pull requests

- Use [Conventional Commits](https://www.conventionalcommits.org/) for both
  commit messages and PR titles, e.g. `feat(login): redesign login page` or
  `fix(db): expire stale client views`.
- Keep PR descriptions short and sound like a person wrote them: a few
  sentences on what changed and why, not an exhaustive changelog.
