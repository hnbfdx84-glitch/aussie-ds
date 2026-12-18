<script setup lang="ts">
import { computed } from 'vue'
import { WarningFilled } from '@element-plus/icons-vue'
import { VARIANT_ALL, type VariantSelection } from '@/composables/useProductVariants'
import type { ProductVariantDimensionKey } from '@/types/catalog'
import type {SkuAttr} from "@/admin-console/api/product.ts";

const props = defineProps<{
  config: SkuAttr[] // 修改为新的数据结构
  selection: VariantSelection
  formatAllOptionLabel: (dim: any) => string
  errors?: Partial<Record<ProductVariantDimensionKey, string>>
}>()

const emit = defineEmits<{
  select: [key: ProductVariantDimensionKey, value: string, attrId: number, attrValueId: number]
}>()

const errorMap = computed(() => props.errors ?? {})

function onChange(key: ProductVariantDimensionKey, value: string, attrId: number) {
  // 查找匹配的属性值对象以获取其ID
  const attr = props.config.find(item => item.attrName === key.toString() || item.id === attrId);
  if (!attr) return;

  // 在attrValues中查找匹配的值并获取ID
  const selectedAttrValue = attr.attrValues.find(av => av.attrValue === value);
  const attrValueId = selectedAttrValue ? selectedAttrValue.id : null;

  emit('select', key, value, attrId, attrValueId)
}

function allOptionLabel() {
  return 'Select'
}
</script>

<template>
  <div class="variant-selector">
    <div
      v-for="attr in config"
      :key="attr.id"
      class="variant-selector__item"
    >
      <div
        class="variant-selector__box"
        :class="{ 'is-error': !!errorMap[attr.attrName as ProductVariantDimensionKey] }"
      >
        <span
          class="variant-selector__box-label"
          :class="{ 'is-error': !!errorMap[attr.attrName as ProductVariantDimensionKey] }"
        >
          {{ attr.attrName }}:
        </span>
        <el-select
          :model-value="selection[attr.attrName as ProductVariantDimensionKey]"
          class="variant-selector__select"
          :class="{ 'is-error': !!errorMap[attr.attrName as ProductVariantDimensionKey] }"
          @update:model-value="onChange(attr.attrName as ProductVariantDimensionKey, $event, attr.id)"
        >
          <el-option
            :key="`${attr.attrName}-all`"
            :label="allOptionLabel()"
            :value="VARIANT_ALL"
          />
          <el-option
            v-for="opt in attr.attrValues"
            :key="opt.id"
            :label="opt.attrValue"
            :value="opt.attrValue"
          />
        </el-select>
      </div>
      <p v-if="errorMap[attr.attrName as ProductVariantDimensionKey]" class="variant-selector__error">
        <el-icon class="variant-selector__error-icon"><WarningFilled /></el-icon>
        <span>{{ errorMap[attr.attrName as ProductVariantDimensionKey] }}</span>
      </p>
    </div>
  </div>
</template>

<style scoped lang="scss">
.variant-selector {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-bottom: 16px;

  &__item {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  &__box {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid #d1d5db;
    border-radius: 6px;
    background: #f3f4f6;
    transition: border-color 0.2s ease, background-color 0.2s ease;

    &.is-error {
      border-color: #f56c6c;
      background: #fef0f0;
    }
  }

  &__box-label {
    flex-shrink: 0;
    font-size: 14px;
    font-weight: 400;
    color: #6b7280;
    white-space: nowrap;

    &.is-error {
      color: #f56c6c;
    }
  }

  &__select {
    flex: 1;
    min-width: 0;

    :deep(.el-select__wrapper) {
      padding: 0;
      min-height: 42px;
      background: transparent;
      box-shadow: none !important;
    }

    :deep(.el-select__selected-item) {
      font-weight: 700;
      color: #111827;
    }

    :deep(.el-select__caret) {
      color: #111827;
    }

    &.is-error :deep(.el-select__selected-item) {
      color: #111827;
    }
  }

  &__error {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 0;
    font-size: 13px;
    line-height: 1.4;
    color: #f56c6c;
  }

  &__error-icon {
    font-size: 14px;
    flex-shrink: 0;
  }
}
</style>
