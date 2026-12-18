<script setup lang="ts">
import { ref } from 'vue'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminHeaderCard from '@/admin-console/components/AdminHeaderCard.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'

const rows = ref([
  { role: '超级管理员', scope: '全部数据', menus: '全部菜单', updatedAt: '2026-05-28 11:20' },
  { role: '运营经理', scope: '部门数据', menus: '商品/订单/营销', updatedAt: '2026-05-27 19:10' },
  { role: '客服专员', scope: '本人数据', menus: '订单/售后', updatedAt: '2026-05-27 18:30' },
])
</script>

<template>
  <AdminPageShell>
    <AdminHeaderCard title="数据权限" subtitle="配置角色的数据访问范围（全部、部门、本人）。" />

    <AdminFilterCard>
      <el-form :inline="true">
        <el-form-item label="角色名称"><el-input placeholder="输入角色名称" /></el-form-item>
        <el-form-item label="权限范围">
          <el-select placeholder="请选择" style="width: 160px">
            <el-option label="全部" value="" />
            <el-option label="全部数据" value="all" />
            <el-option label="部门数据" value="dept" />
            <el-option label="本人数据" value="self" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary">搜索</el-button>
          <el-button>重置</el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <AdminTableCard :total="rows.length" :show-pagination="false">
      <el-table :data="rows" style="width: 100%">
        <el-table-column prop="role" label="角色" min-width="160" />
        <el-table-column prop="scope" label="权限范围" min-width="140" />
        <el-table-column prop="menus" label="生效菜单" min-width="180" />
        <el-table-column prop="updatedAt" label="更新时间" min-width="160" />
        <el-table-column label="操作" width="120" align="center">
          <template #default>
            <AdminTableActions>
              <AdminActionButton>编辑</AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>
  </AdminPageShell>
</template>
