<script lang="ts">
import type { LayoutProps } from './$types'

const { children }: LayoutProps = $props()
</script>

<div class="AuthLayout">
  <div class="column">
    <a class="wordmark" href="/login">ΛΣӨП</a>

    <main class="card">
      {@render children?.()}
    </main>
  </div>
</div>

<style>
  .AuthLayout {
    min-height: 100dvh;
    display: grid;
    justify-items: center;
    align-items: start;
    padding: var(--size-16) var(--size-5) var(--size-8);
    background: var(--theme-background);
    color: var(--theme-text-main);

    @media (min-width: 640px) {
      align-items: center;
      padding-block: var(--size-8);
    }
  }

  .column {
    width: 100%;
    max-width: var(--width-xs);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--size-8);
  }

  .wordmark {
    font-size: var(--scale-4);
    font-weight: var(--weight-bold);
    letter-spacing: 0.15em;
    /* balance the trailing letter-spacing so the mark is optically centred */
    padding-inline-start: 0.15em;
    line-height: var(--line-none);
    text-decoration: none;

    /* letterpress: a shade darker than the page, lit from above so the
       glyphs read as pressed into the surface */
    color: var(--color-grey-300);
    text-shadow:
      0 1px 0 rgba(255, 255, 255, 0.9),
      0 -1px 0 rgba(0, 0, 0, 0.12);
  }

  .card {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--size-6);

    @media (min-width: 640px) {
      background: var(--theme-background-body);
      padding: var(--size-10) var(--size-8);
      border: 1px solid var(--theme-border);
    }
  }
</style>
