<script setup lang="ts">
import { computed } from 'vue'
import type { Component } from 'vue'
import type { AdminMenuNode } from '@/admin-console/api/auth'
import { normalizeAdminPath } from '@/admin-console/utils/admin-menu'

defineOptions({ name: 'AdminMenuTreeItem' })

const props = defineProps<{
  node: AdminMenuNode
  iconMap: Record<string, Component>
}>()

const menuPath = computed(() => normalizeAdminPath(props.node.path || props.node.apppath))
const hasChildren = computed(() => (props.node.children?.length ?? 0) > 0)
const iconComponent = computed(() => props.node.icon ? props.iconMap[props.node.icon] : undefined)
const submenuIndex = computed(() => menuPath.value || String(props.node.id ?? props.node.name ?? 'menu'))
</script>

<template>
  <el-menu-item v-if="!hasChildren && menuPath" :index="menuPath">
    <el-icon v-if="iconComponent">
      <component :is="iconComponent" />
    </el-icon>
    <span class="admin-menu-label">{{ node.name }}</span>
  </el-menu-item>

  <el-sub-menu v-else :index="submenuIndex">
    <template #title>
      <el-icon v-if="iconComponent">
        <component :is="iconComponent" />
      </el-icon>
      <span class="admin-menu-label">{{ node.name }}</span>
    </template>

    <AdminMenuTreeItem
      v-for="child in node.children || []"
      :key="child.id ?? child.path ?? child.name"
      :node="child"
      :icon-map="iconMap"
    />
  </el-sub-menu>
</template>
