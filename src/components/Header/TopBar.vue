<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import { useCurrencyStore, type CurrencyCode } from '@/stores/currency'
import { useI18n } from 'vue-i18n'
import LocaleSwitcher from '@/components/LocaleSwitcher.vue'

const { t } = useI18n()
const emit = defineEmits<{
  openSupport: []
}>()

const route = useRoute()
const currencyStore = useCurrencyStore()
const region = ref('AU')

const isHelpRoute = computed(() => {
  const name = route.name
  return name === 'HelpCenter' || name === 'HelpCategory' || name === 'HelpArticleDetail'
})

const regionOptions = [
  { label: t('common.regionAu'), value: 'AU' },
  { label: t('common.regionUs'), value: 'US' },
]
</script>

<template>
  <div class="top-bar">
    <div class="container top-bar__inner">
      <div class="top-bar__left" />

      <div class="top-bar__right">
        <RouterLink
          :to="{ name: 'HelpCenter' }"
          class="top-bar__nav"
          :class="{ 'is-active': isHelpRoute }"
        >
          {{ t('header.helpCenter') }}
        </RouterLink>
        <LocaleSwitcher tone="dark" />
        <!--顶栏工单功能与国家功能注释-->
        <!--顶栏国家选项-->
<!--        <el-dropdown trigger="click" @command="(v: string) => (region = v)">-->
<!--          <span class="top-bar__link">-->
<!--            {{ regionOptions.find((o) => o.value === region)?.label ?? 'AU 澳大利亚' }}-->
<!--            <el-icon><ArrowDown /></el-icon>-->
<!--          </span>-->
<!--          <template #dropdown>-->
<!--            <el-dropdown-menu>-->
<!--              <el-dropdown-item-->
<!--                v-for="item in regionOptions"-->
<!--                :key="item.value"-->
<!--                :command="item.value"-->
<!--              >-->
<!--                {{ item.label }}-->
<!--              </el-dropdown-item>-->
<!--            </el-dropdown-menu>-->
<!--          </template>-->
<!--        </el-dropdown>-->

<!--        <el-button type="primary" link class="top-bar__support" @click="emit('openSupport')">-->
<!--          {{ t('header.customerSupport') }}-->
<!--        </el-button>-->
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.top-bar {
  background: var(--primary-blue);
  color: #fff;
  font-size: 13px;

  &__inner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 44px;
  }

  &__nav {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    padding: 0 4px;
    color: rgba(255, 255, 255, 0.85);
    text-decoration: none;
    font-size: 13px;
    line-height: 1;
    cursor: pointer;
    transition: color 0.15s, font-weight 0.15s;

    &:hover,
    &.is-active {
      color: #fff;
    }

    &.is-active {
      font-weight: 700;
    }
  }

  &__right {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  &__link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    color: #fff;
  }

  &__currency {
    width: 88px;

    :deep(.el-select__wrapper) {
      box-shadow: none;
      background-color: #f5f7fa;
      border: 1px solid #dcdfe6;
      color: #606266;
    }
  }

  &__support {
    color: #fff !important;
  }
}

@media (max-width: 768px) {
  .top-bar__link {
    display: none;
  }
}
</style>
