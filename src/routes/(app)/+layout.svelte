<script lang="ts">
import CalendarDaysIcon from '@lucide/svelte/icons/calendar-days'
import HistoryIcon from '@lucide/svelte/icons/history'
import PlusIcon from '@lucide/svelte/icons/plus'
import SettingsIcon from '@lucide/svelte/icons/settings'
import TagsIcon from '@lucide/svelte/icons/tags'

import type { LayoutProps } from './$types'

import { PUBLIC_APP_VERSION } from '$app/env/public'
import { page } from '$app/state'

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

const navItems = [
  // on mobile, the floating add button takes the place of this tab
  {
    href: '/add',
    label: 'Add',
    icon: PlusIcon,
    match: ['/add'],
    desktopOnly: true,
  },
  { href: '/log', label: 'Log', icon: HistoryIcon, match: ['/log', '/edit'] },
  { href: '/label', label: 'Labels', icon: TagsIcon, match: ['/label'] },
  {
    href: '/calendar/year',
    label: 'Year',
    icon: CalendarDaysIcon,
    match: ['/calendar'],
  },
  {
    href: '/settings',
    label: 'Settings',
    icon: SettingsIcon,
    match: ['/settings'],
  },
]

const isActive = (match: string[]) =>
  match.some(
    (prefix) =>
      page.url.pathname === prefix ||
      page.url.pathname.startsWith(`${prefix}/`),
  )

const showAddButton = $derived(!isActive(['/add']))
</script>

<ServiceWorker />

<Status {store} />

<header class="AppHeader">
  <div class="brand">
    <h1 class="title">
      <a class="wordmark" href="/add">ΛΣӨП</a>
    </h1>
    <span class="version" title="App version">v{PUBLIC_APP_VERSION}</span>
  </div>

  <nav>
    {#each navItems as item (item.href)}
      {@const active = isActive(item.match)}
      <a
        href={item.href}
        class:active
        class:desktopOnly={item.desktopOnly}>
        <item.icon class="navIcon" size={16} />
        <span>{item.label}</span>
      </a>
    {/each}
  </nav>
</header>

{#if isStoreLoading}
  <div class="loading">Loading ({loadingDuration}ms)...</div>
{:else}
  {@render children?.()}
{/if}

{#if showAddButton}
  <!-- keeps the end of the page clear of the floating button -->
  <div class="addButtonSpacer"></div>

  <a class="addButton" href="/add">
    <PlusIcon size={26} />
  </a>
{/if}

<style>
  .AppHeader {
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: var(--size-6);
    padding-inline: var(--size-6);
    background: var(--theme-background-body);
    border-bottom: 1px solid var(--theme-border);

    @media (max-width: 640px) {
      flex-direction: column;
      gap: 0;
      padding-inline: 0;
    }
  }

  .brand {
    display: flex;
    align-items: baseline;
    gap: var(--size-2);
    padding-block: var(--size-4);

    @media (max-width: 640px) {
      position: relative;
      justify-content: center;
      padding-block: var(--size-4) var(--size-2);
    }
  }

  .title {
    margin: 0;
    font: inherit;
    line-height: var(--line-none);
  }

  .wordmark {
    font-size: var(--scale-2);
    font-weight: var(--weight-bold);
    letter-spacing: 0.15em;
    line-height: var(--line-none);
    color: var(--theme-text-bright);
    text-decoration: none;

    @media (max-width: 640px) {
      /* balance the trailing letter-spacing so the mark is optically centred */
      padding-inline-start: 0.15em;
    }
  }

  .version {
    font-size: var(--scale-000);
    line-height: var(--line-none);
    color: var(--theme-text-muted);
    font-variant-numeric: tabular-nums;

    /* keep the wordmark centred on mobile */
    @media (max-width: 640px) {
      position: absolute;
      right: var(--size-4);
      top: 50%;
      translate: 0 -50%;
    }
  }

  nav {
    display: flex;
    align-items: center;
    gap: var(--size-1);

    @media (max-width: 640px) {
      padding: 0 var(--size-2) var(--size-2);
    }
  }

  nav > a {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: var(--size-2) var(--size-3);
    font-size: var(--scale-00);
    line-height: var(--line-none);
    color: var(--theme-text-muted);
    text-decoration: none;
    transition:
      color var(--theme-animation-duration) var(--easing-standard),
      background-color var(--theme-animation-duration)
        var(--easing-standard);

    @media (max-width: 640px) {
      /* size to the label so long ones like "Settings" don't get squeezed */
      flex: auto;
      justify-content: center;
      min-height: var(--size-10);
      padding-inline: var(--size-2);
    }

    :global(.navIcon) {
      flex-shrink: 0;
    }

    /* touch screens would leave a tapped tab stuck in its hover state */
    @media (hover: hover) {
      &:hover {
        color: var(--theme-text-main);
      }
    }

    &:focus-visible {
      outline: 2px solid var(--theme-focus);
      outline-offset: 0;
    }

    &.active {
      color: var(--theme-accent-text);
      background: var(--theme-accent-subtle);

      :global(.navIcon) {
        color: var(--theme-accent);
      }
    }
  }

  nav > a.desktopOnly {
    @media (max-width: 640px) {
      display: none;
    }
  }

  .addButton,
  .addButtonSpacer {
    display: none;
  }

  @media (max-width: 640px) {
    .addButtonSpacer {
      display: block;
      height: calc(var(--size-14) + var(--size-8));
      margin-bottom: env(safe-area-inset-bottom);
    }

    .addButton {
      position: fixed;
      right: calc(var(--size-5) + env(safe-area-inset-right));
      bottom: calc(var(--size-5) + env(safe-area-inset-bottom));
      z-index: var(--layer-3);

      display: grid;
      place-items: center;
      width: var(--size-14);
      height: var(--size-14);
      border-radius: var(--radius-full);

      background: var(--theme-text-bright);
      color: var(--theme-background-body);
      box-shadow: var(--shadow-sm);

      -webkit-tap-highlight-color: transparent;
      transition: scale var(--theme-animation-duration) var(--easing-standard);

      &:active {
        scale: 0.94;
      }

      &:focus-visible {
        outline: 2px solid var(--theme-focus);
        outline-offset: 3px;
      }
    }
  }

  .loading {
    display: flex;
    justify-content: center;
    align-items: center;
    height: 100vh;
  }
</style>
