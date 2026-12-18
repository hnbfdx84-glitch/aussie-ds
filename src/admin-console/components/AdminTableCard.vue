<script setup lang="ts">
import { ADMIN_DEFAULT_PAGE_SIZE, ADMIN_PAGE_SIZES } from '@/admin-console/composables/useAdminPagination'

withDefaults(
  defineProps<{
    total?: number
    showPagination?: boolean
    currentPage?: number
    pageSize?: number
  }>(),
  {
    total: 0,
    showPagination: true,
    currentPage: 1,
    pageSize: ADMIN_DEFAULT_PAGE_SIZE,
  },
)

const emit = defineEmits<{
  (e: 'page-change', page: number): void
  (e: 'page-size-change', size: number): void
}>()

function handleCurrentChange(page: number) {
  emit('page-change', page)
}

function handleSizeChange(size: number) {
  emit('page-size-change', size)
}


</script>

<template>
  <el-card
    shadow="never"
    class="admin-table-card"
    :class="{ 'admin-table-card--paged': showPagination }"
  >
    <div v-if="$slots.toolbar" class="admin-table-card__toolbar">
      <slot name="toolbar" />
    </div>
    <slot />
    <div v-if="showPagination" class="admin-table-card__pager">
      <el-pagination
        layout="total, sizes, prev, pager, next"
        :current-page="currentPage"
        :page-size="pageSize"
        :total="total"
        :page-sizes="[...ADMIN_PAGE_SIZES]"
        @current-change="handleCurrentChange"
        @size-change="handleSizeChange"
      />
    </div>
  </el-card>
</template>

<style scoped lang="scss">
.admin-table-card__toolbar {
  margin-bottom: 12px;
}

.admin-table-card__pager {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}

.admin-table-card--paged {
  :deep(.el-table__body-wrapper) {
    max-height: 520px;
    overflow-y: auto;
  }
  :deep(.el-table__fixed-body-wrapper) {
    max-height: 520px;
    overflow-y: auto;
  }
  :deep(.el-table .el-scrollbar__wrap) {
    max-height: 520px;
  }
}
</style>
