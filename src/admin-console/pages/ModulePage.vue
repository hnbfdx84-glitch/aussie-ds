<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import { adminModuleSchemas } from '@/admin-console/config/modules'
import { ADMIN_PAGE_SIZES, useAdminPagination } from '@/admin-console/composables/useAdminPagination'

const route = useRoute()
const activeTab = ref('全部')

const schema = computed(() => {
  const key = String(route.meta.moduleKey || '')
  return adminModuleSchemas[key]
})

const query = reactive<Record<string, string>>({})

const allRows = computed(() => {
  const columns = schema.value?.columns ?? []
  return Array.from({ length: 30 }, (_, i) => {
    const obj: Record<string, string> = {}
    columns.forEach((c) => {
      obj[c] = `${c}示例${i + 1}`
    })
    return obj
  })
})

const pager = useAdminPagination(allRows)
</script>

<template>
  <div v-if="schema" class="module-page">
    <el-card shadow="never" class="module-page__head">
      <h3>{{ schema.title }}</h3>
      <p>{{ schema.subtitle }}</p>
    </el-card>

    <el-card v-if="schema.tabs?.length" shadow="never">
      <el-tabs v-model="activeTab">
        <el-tab-pane
          v-for="tab in schema.tabs"
          :key="tab"
          :name="tab"
          :label="tab"
        />
      </el-tabs>
    </el-card>

    <el-card v-if="schema.filters?.length" shadow="never">
      <el-form :inline="true">
        <template v-for="f in schema.filters" :key="f.key">
          <el-form-item :label="f.label">
            <el-input
              v-if="f.type === 'input'"
              v-model="query[f.key]"
              :placeholder="f.placeholder || `请输入${f.label}`"
            />
            <el-select
              v-else-if="f.type === 'select'"
              v-model="query[f.key]"
              :placeholder="f.placeholder || `请选择${f.label}`"
              style="width: 200px"
            >
              <el-option
                v-for="op in f.options || []"
                :key="op.value"
                :label="op.label"
                :value="op.value"
              />
            </el-select>
            <el-date-picker
              v-else
              v-model="query[f.key]"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
            />
          </el-form-item>
        </template>
        <el-form-item>
          <el-button type="primary">搜索</el-button>
          <el-button>重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never">
      <div class="module-page__actions">
        <el-button
          v-for="btn in schema.actions || []"
          :key="btn"
          :type="btn.includes('新增') || btn.includes('添加') ? 'primary' : 'default'"
        >
          {{ btn }}
        </el-button>
      </div>

      <el-table :data="pager.pageRows.value" style="width: 100%" max-height="520">
        <el-table-column type="selection" width="48" />
        <el-table-column
          v-for="col in schema.columns"
          :key="col"
          :label="col"
          :prop="col"
          min-width="140"
        />
      </el-table>

      <div class="module-page__pager">
        <el-pagination
          background
          layout="total, sizes, prev, pager, next"
          :total="pager.total.value"
          :current-page="pager.pageNum.value"
          :page-size="pager.pageSize.value"
          :page-sizes="[...ADMIN_PAGE_SIZES]"
          @current-change="pager.onPageChange"
          @size-change="pager.onSizeChange"
        />
      </div>
    </el-card>
  </div>
</template>

<style scoped lang="scss">
.module-page {
  display: flex;
  flex-direction: column;
  gap: 16px;

  &__head {
    h3 {
      margin: 0 0 4px;
      font-size: 24px;
      color: #1e293b;
    }
    p {
      margin: 0;
      font-size: 13px;
      color: #64748b;
    }
  }

  &__actions {
    margin-bottom: 12px;
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
  }

  &__pager {
    margin-top: 12px;
    display: flex;
    justify-content: flex-end;
  }

  :deep(.el-table__body-wrapper) {
    max-height: 520px;
    overflow-y: auto;
  }
}
</style>
