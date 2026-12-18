<script setup lang="ts">
import {useRoute} from 'vue-router'
import AdminShell from '@/admin-console/components/AdminShell.vue'

const route = useRoute()

// function clearInputsInSection(target: HTMLElement) {
//   const scope = target.closest('.el-card') || document
//   const inputs = scope.querySelectorAll('input')
//   inputs.forEach((input) => {
//     ;(input as HTMLInputElement).value = ''
//     input.dispatchEvent(new Event('input', { bubbles: true }))
//     input.dispatchEvent(new Event('change', { bubbles: true }))
//   })
// }

</script>

<template>
  <AdminShell :title="String(route.meta.title || '管理后台')">
    <router-view />
  </AdminShell>
</template>

<style lang="scss">
.admin-shell__content {
  background: #f3f6fb;

  .el-card {
    border: 1px solid #dbe3ef;
    border-radius: 12px;
    box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06);
  }

  .el-form-item__label {
    color: var(--text-secondary);
    font-size: var(--font-size-xs);
    font-weight: 500;
    font-family: var(--font-sans);
  }

  .el-input__wrapper,
  .el-select__wrapper,
  .el-textarea__inner,
  .el-date-editor.el-input__wrapper {
    border-radius: 8px;
    box-shadow: 0 0 0 1px #d9e2ef inset;
    background: #fff;
  }

  .el-input__wrapper.is-focus,
  .el-select__wrapper.is-focused,
  .el-date-editor.el-input__wrapper.is-focus {
    box-shadow: 0 0 0 1px #3b82f6 inset !important;
  }

  // .el-button:not(.custom-button--native) {
  //   border-radius: 8px;
  //   font-weight: 500;
  //   height: 34px;
  //   padding: 0 14px;
  // }

  // .el-button--primary:not(.custom-button--native) {
  //   border-color: transparent;
  //   background: linear-gradient(135deg, #2563eb, #4338ca);
  //   box-shadow: 0 4px 10px rgba(37, 99, 235, 0.25);
  // }

  // .el-button:not(.el-button--primary):not(.is-link):not(.custom-button--native) {
  //   border-color: #e2e8f0;
  //   color: #475569;
  //   background: #fff;
  // }

  // .el-button:not(.el-button--primary):not(.is-link):not(.custom-button--native):hover {
  //   background: #f8fafc;
  //   color: #1e293b;
  // }

  // .el-button.is-link:not(.custom-button--native) {
  //   padding: 0;
  //   height: auto;
  //   font-size: 13px;
  // }

  .el-table {
    --el-table-header-bg-color: #f1f5fb;
    --el-table-header-text-color: #475569;
    --el-table-border-color: #e2e8f0;
    --el-table-row-hover-bg-color: #f4f8ff;
    border-radius: 10px;
    overflow: hidden;
  }

  .admin-table-card--paged .el-table__body-wrapper,
  .admin-table-card--paged .el-table__fixed-body-wrapper {
    max-height: 580px;
    overflow-y: auto;
  }

  .el-table th.el-table__cell {
    font-size: var(--font-size-xs);
    letter-spacing: 0.01em;
    font-weight: 700;
  }

  .el-table td.el-table__cell {
    color: var(--text-secondary);
    font-family: var(--font-sans);
    font-size: var(--font-size-sm);
    vertical-align: middle;
  }

  .el-table td.el-table__cell .cell:has(.admin-table-actions) {
    display: flex;
    align-items: center;
    justify-content: center;
    height: 100%;
    line-height: normal;
  }

  .el-table td.el-table__cell .cell .admin-table-actions {
    width: 100%;
  }

  .el-pagination {
    --el-pagination-button-height: 34px;
    --el-pagination-button-width: 34px;
  }

  .el-tag {
    border-radius: 999px;
    background-color: transparent;
  }

}
</style>
