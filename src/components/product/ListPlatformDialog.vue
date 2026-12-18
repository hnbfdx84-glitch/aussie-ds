<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage } from 'element-plus'
import { InfoFilled } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const visible = defineModel<boolean>('visible', { default: false })

defineProps<{
  productName?: string
}>()

type Platform = 'amazon' | 'shopify'

const selected = ref<Platform | null>(null)

function pick(platform: Platform) {
  if (selected.value === platform) {
    const label = platform === 'amazon' ? 'Amazon' : 'Shopify'
    ElMessage.success(t('listPlatform.selectedPlatform', { label }))
    visible.value = false
    return
  }
  selected.value = platform
}
</script>

<template>
  <el-dialog
      v-model="visible"
      :title="t('listPlatform.title')"
      width="520px"
      class="list-platform-dialog"
      destroy-on-close
      align-center
      :close-on-click-modal="false"
      @closed="selected = null"
  >
    <p class="list-platform__hint">{{ t('listPlatform.selectPlatform') }}</p>

    <div class="list-platform__cards">
      <button
        type="button"
        class="list-platform__card"
        :class="{ 'is-selected': selected === 'amazon' }"
        @click="pick('amazon')"
      >
        <span class="list-platform__logo list-platform__logo--amazon" aria-hidden="true">
          <span class="amazon-text">amazon</span>
        </span>
      </button>
      <button
        type="button"
        class="list-platform__card"
        :class="{ 'is-selected': selected === 'shopify' }"
        @click="pick('shopify')"
      >
        <span class="list-platform__logo list-platform__logo--shopify" aria-hidden="true">
          <svg class="shopify-bag" viewBox="0 0 28 32" width="26" height="30" aria-hidden="true">
            <path
              fill="#95BF47"
              d="M19.5 3.2c-.1 0-.3 0-.4.1-.8.3-1.6 1.1-2.2 2.1-.6-.2-1.3-.3-2-.3-3.4 0-6.2 1.1-8 2.8-.5.5-.8 1.1-.8 1.8v14.6c0 1.2 1 2.2 2.2 2.2h21.6c1.2 0 2.2-1 2.2-2.2V9.5c0-.7-.3-1.3-.8-1.8-1.8-1.7-4.6-2.8-8-2.8-.7 0-1.4.1-2 .3-.5-1-1.3-1.8-2.2-2.1-.1-.1-.3-.1-.4-.1h-.2z"
            />
          </svg>
          <span class="shopify-text">shopify</span>
        </span>
      </button>
    </div>

    <p class="list-platform__footer">
      <el-icon class="list-platform__info-icon"><InfoFilled /></el-icon>
      {{ t('listPlatform.platformComing') }}
    </p>

  </el-dialog>
</template>

<style scoped lang="scss">
.list-platform {
  &__hint {
    margin: 0 0 16px;
    font-size: 14px;
    color: #374151;
  }

  &__cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
    margin-bottom: 20px;
  }

  &__card {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 100px;
    padding: 20px 16px;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    cursor: pointer;
    transition: border-color 0.2s, box-shadow 0.2s;

    &:hover {
      border-color: #2563eb;
      box-shadow: 0 0 0 1px rgba(37, 99, 235, 0.18);
    }

    &.is-selected {
      border-color: #2563eb;
      box-shadow: 0 0 0 1px rgba(37, 99, 235, 0.18);
    }
  }

  &__logo {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;

    &--amazon .amazon-text {
      font-family: 'Amazon Ember', Arial, sans-serif;
      font-size: 24px;
      font-weight: 400;
      letter-spacing: -0.5px;
      color: #111827;
      text-transform: lowercase;
      position: relative;
      padding-bottom: 4px;

      &::after {
        content: '';
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100%;
        height: 3px;
        background: linear-gradient(90deg, transparent 8%, #ff9900 20%, #ff9900 75%, transparent 92%);
        border-radius: 0 0 40% 40%;
        transform: scaleY(0.85);
      }
    }

    &--shopify {
      .shopify-text {
        font-size: 24px;
        font-weight: 600;
        color: #111827;
        letter-spacing: -0.3px;
        text-transform: lowercase;
      }
    }
  }

  &__footer {
    display: flex;
    align-items: flex-start;
    gap: 6px;
    margin: 0;
    font-size: 13px;
    line-height: 1.5;
    color: #9ca3af;
  }

  &__info-icon {
    flex-shrink: 0;
    margin-top: 2px;
    font-size: 14px;
    color: #9ca3af;
  }

}

:deep(.list-platform-dialog) {
  .el-dialog__header {
    padding: 18px 22px 8px;
    margin-right: 0;
  }

  .el-dialog__title {
    font-size: 16px;
    font-weight: 600;
    color: #111827;
  }

  .el-dialog__body {
    padding: 8px 22px 22px;
  }

  .el-dialog__headerbtn {
    top: 14px;
    right: 14px;
  }
}
</style>
