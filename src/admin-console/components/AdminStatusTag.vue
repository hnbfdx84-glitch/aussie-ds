<script setup lang="ts">
const props = defineProps<{
  text: string
}>()

function resolveType(text: string): 'success' | 'warning' | 'info' | 'primary' | 'danger' {
  if (text === '待支付') return 'danger'
  if (['已发布', '上架中', '导入成功', '已发货', '已完成', '已完结', '显示', '启用', '是'].includes(text)) return 'success'
  if (['草稿', '待处理', '待发货', '处理中', '已置顶'].includes(text)) return 'warning'
  if (['部分失败', '已取消', '下架中', '已归档', '未置顶', '隐藏', '停用', '否'].includes(text)) return 'info'
  return 'primary'
}
</script>

<template>
  <el-tag :type="resolveType(props.text)" size="small">
    {{ props.text }}
  </el-tag>
</template>
