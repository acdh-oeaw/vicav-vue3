<script setup lang="ts">
const props = defineProps<{ dictId: string; entryId: string }>();
const emit = defineEmits<{
	lookup: [entryId: string, trigger: HTMLElement];
}>();

const { data, isPending, error } = useDictsEntries({
	dictId: props.dictId,
	queryParams: { q: `sid=${props.entryId}`, format: "json" },
});
const missing = computed(() => error.value instanceof Response && error.value.status === 404);
const entry = computed(() => data.value?._embedded.entries[0]);
</script>

<template>
	<p v-if="isPending" role="status">Loading dictionary entry…</p>
	<p v-else-if="error && !missing" role="status">Could not load dictionary entry.</p>
	<DictEntry
		v-else-if="entry"
		:dict-id="dictId"
		:entry="entry"
		expanded
		@lookup="(id, trigger) => emit('lookup', id, trigger)"
	/>
	<p v-else role="status">Dictionary entry unavailable.</p>
</template>
