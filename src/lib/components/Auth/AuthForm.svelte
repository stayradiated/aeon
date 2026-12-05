<script lang="ts">
import type { Snippet } from 'svelte'

import { enhance } from '$app/forms'

type Props = {
  action: string
  children: Snippet<[{ submitting: boolean }]>
}

const { action, children }: Props = $props()

let submitting = $state(false)
</script>

<form
  class="AuthForm"
  {action}
  method="post"
  use:enhance={() => {
    submitting = true
    return async ({ update }) => {
      try {
        await update()
      } finally {
        submitting = false
      }
    }
  }}>
  {@render children({ submitting })}
</form>

<style>
  .AuthForm {
    display: flex;
    flex-direction: column;
    gap: var(--size-4);
  }
</style>
