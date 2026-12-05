<script lang="ts">
import type { PageProps } from './$types'

import AuthForm from '#lib/components/Auth/AuthForm.svelte'
import AuthIntro from '#lib/components/Auth/AuthIntro.svelte'
import FormError from '#lib/components/Auth/FormError.svelte'
import SubmitButton from '#lib/components/Auth/SubmitButton.svelte'
import TextField from '#lib/components/Auth/TextField.svelte'

const { form }: PageProps = $props()
const error = $derived(form?.error)
</script>

<AuthIntro title="Log in to Aeon">
  Enter your email and we'll send you a code to sign in.
</AuthIntro>

<AuthForm action="?/login">
  {#snippet children({ submitting })}
    <TextField
      id="email"
      label="Email address"
      placeholder="you@example.com"
      type="email"
      name="email"
      autocomplete="email"
      inputmode="email"
      autocapitalize="off"
      spellcheck="false"
      defaultValue={form?.email ?? ''}
      invalid={Boolean(error)}
      required
    />

    {#if error}
      <FormError message={error} />
    {/if}

    <SubmitButton pending={submitting}>
      {submitting ? 'Sending code…' : 'Continue'}
    </SubmitButton>
  {/snippet}
</AuthForm>
