<script lang="ts">
import type { HTMLInputAttributes } from 'svelte/elements'

type Props = Omit<HTMLInputAttributes, 'id'> & {
  id: string
  label: string
  invalid?: boolean
  variant?: 'text' | 'code'
}

const {
  id,
  label,
  invalid = false,
  variant = 'text',
  ...restProps
}: Props = $props()
</script>

<div class="TextField">
  <label for={id}>{label}</label>
  <input {id} class:invalid class:code={variant === 'code'} {...restProps} />
</div>

<style>
  .TextField {
    display: flex;
    flex-direction: column;
    gap: var(--size-2);
  }

  label {
    font-size: var(--scale-00);
    font-weight: var(--weight-bold);
    color: var(--theme-text-main);
  }

  input {
    width: 100%;
    min-height: var(--size-12);
    padding: var(--size-2) var(--size-3);
    font-size: var(--scale-1);
    line-height: var(--line-md);
    color: var(--theme-form-text);
    background: var(--theme-background-body);
    border: 1px solid var(--color-grey-300);
    border-radius: 0;
    appearance: none;
    transition: border-color 120ms var(--easing-standard);

    &::placeholder {
      color: var(--theme-form-placeholder);
    }

    &:hover {
      border-color: var(--color-grey-400);
    }

    &:focus {
      /* a hard 2px edge instead of a soft glow */
      border-color: var(--color-blue-700);
      outline: 1px solid var(--color-blue-700);
      outline-offset: -2px;
    }

    &.invalid {
      border-color: var(--color-red-500);
      outline-color: var(--color-red-500);
    }

    &.code {
      font-family: var(--font-mono);
      letter-spacing: 0.15em;
      text-transform: uppercase;
      text-align: center;
    }
  }
</style>
