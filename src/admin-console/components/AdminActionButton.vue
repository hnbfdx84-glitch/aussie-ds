<script setup lang="ts">
export type AdminActionVariant = 'primary' | 'warning' | 'info' | 'danger' | 'success' | 'default'

withDefaults(
  defineProps<{
    variant?: AdminActionVariant
  }>(),
  {
    variant: 'primary',
  },
)

defineOptions({ inheritAttrs: false })
</script>

<template>
  <el-button
    class="admin-action-btn"
    :class="`admin-action-btn--${variant}`"
    round
    size="small"
    v-bind="$attrs"
  >
    <slot />
  </el-button>
</template>

<style lang="scss">
.admin-action-btn.el-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin: 0;
  border-radius: 999px;
  border: none !important;
  font-size: 12px;
  letter-spacing: 0.2px;
  line-height: 1;
  white-space: nowrap;
  color: #fff !important;
  box-shadow: 0 8px 18px rgba(37, 99, 235, 0.16);
  transition: transform 0.18s ease, box-shadow 0.18s ease, opacity 0.18s ease;

  .el-icon {
    font-size: 13px;
    margin-right: 2px;
  }
}

.admin-action-btn.el-button:hover:not(.is-disabled) {
  transform: translateY(-1px);
  box-shadow: 0 12px 22px rgba(37, 99, 235, 0.22);
  opacity: 0.96;
}

.admin-action-btn.el-button.is-disabled {
  opacity: 0.5;
  transform: none;
  box-shadow: none;
}

.admin-action-btn--default.el-button {
  background: linear-gradient(135deg, #c0c4cc 0%, #a0a6b4 100%) !important;
  box-shadow: 0 8px 18px rgba(160, 166, 180, 0.16);
}
.admin-action-btn--primary.el-button {
  background: linear-gradient(135deg, #4f7cff 0%, #365dff 100%) !important;
}

.admin-action-btn--warning.el-button {
  background: linear-gradient(135deg, #ff8a4c 0%, #ff6b35 100%) !important;
  box-shadow: 0 8px 18px rgba(255, 107, 53, 0.16);
}

.admin-action-btn--warning.el-button:hover:not(.is-disabled) {
  box-shadow: 0 12px 22px rgba(255, 107, 53, 0.22);
}

.admin-action-btn--info.el-button {
  background: linear-gradient(135deg, #7684a2 0%, #5f6e8b 100%) !important;
  box-shadow: 0 8px 18px rgba(95, 110, 139, 0.16);
}

.admin-action-btn--info.el-button:hover:not(.is-disabled) {
  box-shadow: 0 12px 22px rgba(95, 110, 139, 0.22);
}

.admin-action-btn--danger.el-button {
  background: linear-gradient(135deg, #ff6b7a 0%, #ef4444 100%) !important;
  box-shadow: 0 8px 18px rgba(239, 68, 68, 0.16);
}

.admin-action-btn--danger.el-button:hover:not(.is-disabled) {
  box-shadow: 0 12px 22px rgba(239, 68, 68, 0.22);
}

.admin-action-btn--success.el-button {
  background: linear-gradient(135deg, #34d399 0%, #10b981 100%) !important;
  box-shadow: 0 8px 18px rgba(16, 185, 129, 0.16);
}

.admin-action-btn--success.el-button:hover:not(.is-disabled) {
  box-shadow: 0 12px 22px rgba(16, 185, 129, 0.22);
}
</style>
