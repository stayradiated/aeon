<script lang="ts">
import XIcon from '@lucide/svelte/icons/x'
import * as dateFns from 'date-fns'

import type { PageProps } from './$types'

import { afterNavigate } from '$app/navigation'

import PointManager from '#lib/components/PointManager/PointManager.svelte'

let { data }: PageProps = $props()
const { store } = $derived(data)

let startedAt = $state(dateFns.startOfMinute(new Date()).getTime())

// Close goes back to the app page we came from. Otherwise (opened directly,
// arrived via back/forward, or straight after logging in) it follows its
// href to the log.
let canGoBack = $state(false)
afterNavigate(({ from, type }) => {
  const fromPath = from?.url.pathname
  // a link to /add from /add replaces the history entry, so where we came
  // from hasn't changed
  if (fromPath === '/add') {
    return
  }
  canGoBack =
    (type === 'link' || type === 'goto') &&
    fromPath !== undefined &&
    !fromPath.startsWith('/login')
})

const handleClose = (event: MouseEvent) => {
  // let modified clicks open the log in a new tab/window as usual
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return
  }
  if (canGoBack) {
    event.preventDefault()
    history.back()
  }
}
</script>

<main>
  <div class="titleRow">
    <h3>Add</h3>
    <a class="closeButton" href="/log" onclick={handleClose}>
      <XIcon size={22} />
    </a>
  </div>
  <PointManager {store} initialStartedAt={startedAt} canEditClock />
</main>

<style>
  main {
    max-width: var(--width-md);
    margin: 0 auto;
  }

  .titleRow {
    display: flex;
    align-items: center;
    justify-content: space-between;

    @media (max-width: 640px) {
      padding-inline: var(--size-3) var(--size-1);
    }
  }

  .closeButton {
    display: none;

    @media (max-width: 640px) {
      display: grid;
      place-items: center;
      width: var(--size-11);
      height: var(--size-11);
      color: var(--theme-text-muted);
      -webkit-tap-highlight-color: transparent;

      &:active {
        color: var(--theme-text-bright);
        background: var(--theme-background);
      }

      &:focus-visible {
        outline: 2px solid var(--theme-focus);
        outline-offset: -2px;
      }
    }
  }
</style>
