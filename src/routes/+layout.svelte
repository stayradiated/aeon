<script lang="ts">
import type { LayoutProps } from './$types'

import '@fontsource-variable/ibm-plex-sans/wght.css'
import '@fontsource-variable/ibm-plex-sans/wght-italic.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/700.css'
import '#lib/theme.css'
import '#lib/normalize.css'

const { children }: LayoutProps = $props()
</script>

<svelte:head>
  <title>ΛΣӨП</title>
</svelte:head>

{@render children?.()}
