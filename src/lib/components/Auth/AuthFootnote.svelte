<script lang="ts">
type Props = {
  text: string
  href: string
  linkText: string
}

const { text, href, linkText }: Props = $props()
</script>

<p class="AuthFootnote">{text} <a {href}>{linkText}</a></p>

<style>
  .AuthFootnote {
    margin: 0;
    font-size: var(--scale-00);
    color: var(--theme-text-muted);
    text-align: center;
  }

  a {
    color: var(--color-blue-700);
  }
</style>
