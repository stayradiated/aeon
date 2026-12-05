<script lang="ts">
import type { LayoutProps } from './$types'

import { PUBLIC_APP_VERSION } from '$app/env/public'
import { afterNavigate } from '$app/navigation'

import { watch } from '#lib/utils/watch.svelte.js'

import ServiceWorker from '#lib/components/ServiceWorker.svelte'
import Status from '#lib/components/Status/Status.svelte'

const { data, children }: LayoutProps = $props()
const { store } = $derived(data)

const { _: metaStore } = $derived(watch(store.meta.get('store')))
const isStoreLoading = $derived(metaStore?.state === 'LOADING')

// track loading time
const startLoadingAt = Date.now()
let now = $state(startLoadingAt)
const loadingDuration = $derived(Math.max(0, now - startLoadingAt))

$effect(() => {
  if (!isStoreLoading) {
    return
  }

  const interval = setInterval(() => {
    now = Date.now()
  }, 50)

  return () => {
    clearInterval(interval)
  }
})

$effect(() => {
  if (!isStoreLoading) {
    const duration = Date.now() - startLoadingAt
    console.info(`[Layout] Loaded in ${duration}ms`)
  }
})

let isMenuOpen = $state(false)
const toggleMenuOpen = () => {
  isMenuOpen = !isMenuOpen
}

afterNavigate(() => {
  isMenuOpen = false
})
</script>

<ServiceWorker />

<Status {store} />

<header>
  <h1>ΛΣӨП</h1>
  <span class="version">{PUBLIC_APP_VERSION}</span>

  <nav class:isMenuOpen>
    <div class="menuContainer">
      <a href="/add">Add</a>
      <a href="/log">Log</a>
      <a href="/label">Labels</a>
      <a href="/calendar/year">Year</a>
      <a href="/settings">Settings</a>
    </div>
    <button class="menuToggle" aria-hidden="true" onclick={toggleMenuOpen}>Menu</button>
  </nav>
</header>

{#if isStoreLoading}
  <div class="loading">Loading ({loadingDuration}ms)...</div>
{:else}
  {@render children?.()}
{/if}

<style>
  header {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  h1 {
    color: var(--theme-text-muted);
  }

  nav {
    max-width: 1200px;
    display: flex;
    align-items: center;
    margin: auto;
  }

  .menuContainer > a {
    margin-left: 20px;
    color: var(--theme-text-muted);
    text-decoration: none;
  }
  .menuContainer > a:hover {
    color: var(--theme-text-main);
  }

  .menuToggle {
    display: none;
  }

  @media (max-width: 768px) {
    .menuContainer {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 100vh;
      height: -webkit-fill-available;

      display: flex;
      flex-direction: column;
      justify-content: center;
      align-items: center;

      margin: 0;
      padding-left: 7vw;
      padding-right: 7vw;

      background: var(--color-grey-800);
      z-index: var(--layer-2);

      opacity: 0;
      transform: translateY(-100%);
      transition:
        transform 0.2s,
        opacity 0.2s;
    }

    nav.isMenuOpen > .menuContainer {
      opacity: 1;
      transform: translateY(0);
    }

    .menuToggle {
      display: initial;
      z-index: var(--layer-3);
    }

    .menuContainer > a {
      margin: 0;
      font-size: var(--scale-3);
      font-weight: var(--weight-bold);
      line-height: var(--line-xl);
      color: var(--color-grey-100);
    }
  }

  @supports (padding: max(0px)) {
    header {
      padding-left: max(0px, env(safe-area-inset-left));
      padding-right: max(0px, env(safe-area-inset-right));
    }
  }

  .loading {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100vh;
  }
</style>
