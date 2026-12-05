<script lang="ts">
import type { Snippet } from 'svelte'

type Props = {
  title: string
  children: Snippet
}

const { title, children }: Props = $props()
</script>

<div class="AuthIntro">
  <h1>{title}</h1>
  <p class="lede">{@render children()}</p>
</div>

<style>
  .AuthIntro {
    display: flex;
    flex-direction: column;
    gap: var(--size-2);
  }

  h1 {
    margin: 0;
    font-size: var(--scale-4);
    line-height: var(--line-sm);
    letter-spacing: var(--letter-sm);
    color: var(--theme-text-bright);
  }

  .lede {
    margin: 0;
    color: var(--theme-text-muted);
    line-height: var(--line-md);
  }
</style>
