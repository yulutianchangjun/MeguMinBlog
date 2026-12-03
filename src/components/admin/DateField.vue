<script setup lang="ts">
import { computed } from 'vue'
import { NDatePicker } from 'naive-ui'

/**
 * 日期输入：点开是日历，输入框里也能直接敲 `YYYY-MM-DD`。
 * 对外仍用字符串 `YYYY-MM-DD`，与后端 publishedAt / startDate 一致，
 * 空值统一用 ''（NDatePicker 需要 null 表示未选，这里做一层适配）。
 */

const props = withDefaults(defineProps<{ modelValue: string; placeholder?: string }>(), {
  placeholder: '选择日期，或直接输入 YYYY-MM-DD',
})

const emit = defineEmits<{ 'update:modelValue': [value: string] }>()

const formatted = computed<string | null>({
  get: () => (props.modelValue ? props.modelValue : null),
  set: (next) => emit('update:modelValue', next ?? ''),
})
</script>

<template>
  <n-date-picker
    v-model:formatted-value="formatted"
    type="date"
    value-format="yyyy-MM-dd"
    clearable
    :placeholder="placeholder"
    class="date-field"
  />
</template>

<style scoped>
.date-field {
  width: 100%;
}
</style>
