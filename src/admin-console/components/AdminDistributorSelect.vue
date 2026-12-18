<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  fetchAdminFinanceDistributorOptions,
  type AdminFinanceDistributorStat,
} from '@/admin-console/api/finance'

const props = withDefaults(defineProps<{
  multiple?: boolean
  placeholder?: string
}>(), {
  multiple: false,
  placeholder: '',
})

const model = defineModel<number | number[] | undefined>()
const options = ref<AdminFinanceDistributorStat[]>([])
const optionCache = new Map<number, AdminFinanceDistributorStat>()

function optionLabel(item: AdminFinanceDistributorStat) {
  const name = item.distributorName || '-'
  return item.buyerId ? `${item.buyerId}（${name}）` : name
}

function selectedIds() {
  if (Array.isArray(model.value)) return model.value.filter((id) => id != null)
  if (model.value == null) return []
  return [model.value]
}

const displayOptions = computed(() => {
  const merged = [...options.value]
  const seen = new Set(merged.map((item) => item.userId))
  for (const id of selectedIds()) {
    if (seen.has(id)) continue
    const cached = optionCache.get(id)
    if (!cached) continue
    merged.unshift(cached)
    seen.add(id)
  }
  return merged
})

async function loadOptions(keyword = '') {
  try {
    const list = await fetchAdminFinanceDistributorOptions(keyword)
    list.forEach((item) => optionCache.set(item.userId, item))
    options.value = list
  } catch {
    options.value = []
  }
}

onMounted(() => {
  void loadOptions()
})
</script>

<template>
  <el-select
    v-model="model"
    filterable
    remote
    clearable
    reserve-keyword
    :multiple="props.multiple"
    :collapse-tags="props.multiple"
    :collapse-tags-tooltip="props.multiple"
    :placeholder="props.placeholder || (props.multiple ? '销售渠道（可多选）' : '全部分销商')"
    :remote-method="loadOptions"
    style="width: 280px"
  >
    <el-option
      v-for="item in displayOptions"
      :key="item.userId"
      :label="optionLabel(item)"
      :value="item.userId"
    />
  </el-select>
</template>
