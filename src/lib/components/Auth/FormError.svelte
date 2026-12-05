<script lang="ts">
type Props = {
  message: string
}

const { message }: Props = $props()
</script>

<p class="FormError" role="alert">{message}</p>

<style>
  .FormError {
    margin: 0;
    padding: var(--size-3);
    font-size: var(--scale-00);
    line-height: var(--line-md);
    color: var(--color-red-700);
    background: color-mix(in srgb, var(--color-red-300) 15%, white);
  }
</style>
