<script lang="ts">
import type { Snippet } from 'svelte'

type Props = {
  pending?: boolean
  children: Snippet
}

const { pending = false, children }: Props = $props()
</script>

<button class="SubmitButton" type="submit" disabled={pending}>
  {@render children()}
</button>

<style>
  .SubmitButton {
    width: 100%;
    min-height: var(--size-12);
    margin-top: var(--size-2);
    padding: var(--size-2) var(--size-4);
    font: inherit;
    font-size: var(--scale-1);
    font-weight: var(--weight-bold);
    color: white;
    background: var(--color-blue-700);
    border: none;
    border-radius: 0;
    cursor: pointer;
    transition: background-color 120ms var(--easing-standard);

    &:hover {
      background: #2b6cb0;
    }

    &:active {
      background: #2c5282;
    }

    &:focus-visible {
      outline: 2px solid var(--theme-text-bright);
      outline-offset: 2px;
    }

    &:disabled {
      cursor: progress;
      opacity: 0.7;
    }
  }
</style>
