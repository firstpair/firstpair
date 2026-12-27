<script setup lang="ts">
import { computed } from 'vue'
import records from './generated/zenodo.json'
import { ExternalLink } from '@lucide/vue'

const props = defineProps<{
  slug: string
  edition: { pdf: string; epub: string }
}>()

// First Pair's blob paths carry the first 16 digits of each file's SHA-256.
// Never carry an edition DOI across a replaced file or a language change.
const archive = computed(() => {
  const entry = records[props.slug as keyof typeof records]
  if (!entry || entry.doi !== '10.5281/zenodo.' + entry.record) return null
  for (const format of ['pdf', 'epub'] as const) {
    if (!props.edition[format].includes('/' + format + '/' + entry[format].slice(0, 16) + '-')) return null
  }
  const label = 'epubVersion' in entry
    ? 'PDF ' + entry.version + ' · EPUB ' + entry.epubVersion
    : entry.version
  return { doi: entry.doi, label }
})
</script>

<template>
  <a
    v-if="archive"
    class="edition-doi"
    :href="'https://doi.org/' + archive.doi"
    :title="'Cite the edition archived on Zenodo · ' + archive.label"
    target="_blank"
    rel="noopener noreferrer"
  >
    <span>DOI</span>
    <b>{{ archive.doi }}</b>
    <ExternalLink aria-hidden="true" :size="13" />
  </a>
</template>

<style scoped>
.edition-doi {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  max-width: 100%;
  margin-top: 0.7rem;
  padding-block: 0.25rem;
  color: #62412b;
  font-size: 0.79rem;
  font-weight: 700;
  line-height: 1.4;
  text-decoration: none;
}
.edition-doi span { font-size: 0.7rem; letter-spacing: 0.05em; }
.edition-doi b { font-weight: 500; overflow-wrap: anywhere; text-decoration: underline; text-underline-offset: 0.2em; }
.edition-doi:hover b { text-decoration-thickness: 2px; }
.edition-doi svg { flex: none; }
.book-detail__title .edition-doi { color: #fffdf6; font-size: 0.92rem; }
</style>
