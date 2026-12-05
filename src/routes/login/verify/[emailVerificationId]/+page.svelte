<script lang="ts">
import type { PageProps } from './$types'

import { pluralize } from '#lib/utils/pluralize.js'

import AuthFootnote from '#lib/components/Auth/AuthFootnote.svelte'
import AuthForm from '#lib/components/Auth/AuthForm.svelte'
import AuthIntro from '#lib/components/Auth/AuthIntro.svelte'
import FormError from '#lib/components/Auth/FormError.svelte'
import SubmitButton from '#lib/components/Auth/SubmitButton.svelte'
import TextField from '#lib/components/Auth/TextField.svelte'

const { data, form }: PageProps = $props()
const { email, expiresInMinutes, ttlMinutes } = $derived(data)
const status = $derived(
  form && 'status' in form && form.status ? form.status : data.status,
)
const error = $derived(form && 'error' in form ? form.error : undefined)
</script>

{#if status === 'active'}
  <AuthIntro title="Check your email">
    We sent a sign-in code to <strong>{email}</strong>. It expires in
    {pluralize(expiresInMinutes, 'minute')}.
  </AuthIntro>

  <AuthForm action="?/verify">
    {#snippet children({ submitting })}
      <TextField
        id="token"
        label="Sign-in code"
        variant="code"
        autofocus
        placeholder="XXXX-XXXX"
        type="text"
        name="token"
        autocomplete="one-time-code"
        autocapitalize="characters"
        spellcheck="false"
        invalid={Boolean(error)}
        required
      />

      {#if error}
        <FormError message={error} />
      {/if}

      <SubmitButton pending={submitting}>
        {submitting ? 'Verifying…' : 'Verify and sign in'}
      </SubmitButton>
    {/snippet}
  </AuthForm>

  <AuthFootnote
    text="Wrong email or no code?"
    href="/login"
    linkText="Start over"
  />
{:else}
  {#if status === 'locked'}
    <AuthIntro title="Too many tries">
      That code has been entered incorrectly too many times, so we've switched
      it off to keep your account safe. Get a new code sent to
      <strong>{email}</strong> to try again.
    </AuthIntro>
  {:else}
    <AuthIntro title="This code has expired">
      Sign-in codes only last {ttlMinutes} minutes. Get a new one sent to
      <strong>{email}</strong> to continue.
    </AuthIntro>
  {/if}

  <AuthForm action="/login?/login">
    {#snippet children({ submitting })}
      <input type="hidden" name="email" value={email} />

      {#if error}
        <FormError message={error} />
      {/if}

      <SubmitButton pending={submitting}>
        {submitting ? 'Sending code…' : 'Send a new code'}
      </SubmitButton>
    {/snippet}
  </AuthForm>

  <AuthFootnote
    text="Not your email?"
    href="/login"
    linkText="Use a different one"
  />
{/if}

<style>
  strong {
    color: var(--theme-text-bright);
    font-weight: var(--weight-bold);
    overflow-wrap: anywhere;
  }
</style>
