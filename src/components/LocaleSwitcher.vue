<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { getLocale } from '@/i18n'
import type { Locale } from '@/i18n/types'
import { isZhPublicPath, lockPublicLocale, stripLocalePrefix, toZhPath } from '@/utils/hreflang'

withDefaults(
  defineProps<{
    tone?: 'light' | 'dark'
  }>(),
  { tone: 'light' },
)

const route = useRoute()
const { locale } = useI18n()

const currentLocale = computed(() => getLocale())

function switchLocale(val: Locale) {
  const onZh = isZhPublicPath(route.path)
  if ((val === 'zh-CN') === onZh) return
  lockPublicLocale(val === 'zh-CN' ? 'zh-CN' : 'en-US')
  locale.value = val
  const bare = stripLocalePrefix(route.path)
  const next = val === 'zh-CN' ? toZhPath(bare) : bare
  window.location.assign(`${next}${window.location.search}${window.location.hash}`)
}
</script>

<template>
  <div class="locale-switcher" :class="`locale-switcher--${tone}`" role="group">
    <button
      type="button"
      class="locale-switcher__btn"
      :class="{ 'is-active': currentLocale === 'zh-CN' }"
      @click="switchLocale('zh-CN')"
    >
      中文
    </button>
    <span class="locale-switcher__sep" aria-hidden="true">|</span>
    <button
      type="button"
      class="locale-switcher__btn"
      :class="{ 'is-active': currentLocale === 'en-US' }"
      @click="switchLocale('en-US')"
    >
      EN
    </button>
  </div>
</template>

<style scoped lang="scss">
.locale-switcher {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;

  &__btn {
    min-width: 44px;
    min-height: 44px;
    padding: 0 6px;
    border: none;
    background: transparent;
    cursor: pointer;
    font-size: 13px;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: color 0.15s, font-weight 0.15s;
  }

  &__sep {
    font-size: 12px;
    line-height: 1;
    user-select: none;
  }

  &--dark {
    .locale-switcher__btn {
      color: rgba(255, 255, 255, 0.7);

      &:hover,
      &.is-active {
        color: #fff;
      }

      &.is-active {
        font-weight: 700;
      }
    }

    .locale-switcher__sep {
      color: rgba(255, 255, 255, 0.45);
    }
  }

  &--light {
    .locale-switcher__btn {
      color: #909399;

      &:hover,
      &.is-active {
        color: var(--primary-blue);
      }

      &.is-active {
        font-weight: 700;
      }
    }

    .locale-switcher__sep {
      color: #dcdfe6;
    }
  }
}
</style>
