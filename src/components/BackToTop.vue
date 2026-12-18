<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Top } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'

defineProps<{
  /** 右下角已有客户支持按钮时，上移避免重叠 */
  raised?: boolean
}>()

const { t } = useI18n()
const visible = ref(false)
const SHOW_AFTER = 360
let frame = 0

function update() {
  frame = 0
  visible.value = Math.max(0, window.scrollY || window.pageYOffset) > SHOW_AFTER
}

function onScroll() {
  if (frame) return
  frame = requestAnimationFrame(update)
}

function scrollToTop() {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' })
}

onMounted(() => {
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
})

onUnmounted(() => {
  if (frame) cancelAnimationFrame(frame)
  window.removeEventListener('scroll', onScroll)
})
</script>

<template>
  <Teleport to="body">
    <Transition name="back-to-top">
      <button
        v-if="visible"
        type="button"
        class="back-to-top"
        :class="{ 'back-to-top--raised': raised }"
        :aria-label="t('common.backToTop')"
        @click="scrollToTop"
      >
        <el-icon :size="20"><Top /></el-icon>
      </button>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.back-to-top {
  position: fixed;
  z-index: 1080;
  right: 24px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  width: 44px;
  height: 44px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  color: var(--primary-blue);
  background: #fff;
  cursor: pointer;
  box-shadow:
    0 8px 20px rgba(20, 27, 46, 0.14),
    0 0 0 1px rgba(40, 38, 199, 0.08);

  &:hover {
    color: #fff;
    background: var(--primary-blue);
  }

  &--raised {
    bottom: calc(84px + env(safe-area-inset-bottom, 0px));
  }
}

.back-to-top-enter-active,
.back-to-top-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}

.back-to-top-enter-from,
.back-to-top-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (max-width: 768px) {
  .back-to-top {
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));

    &--raised {
      bottom: calc(76px + env(safe-area-inset-bottom, 0px));
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .back-to-top-enter-active,
  .back-to-top-leave-active {
    transition: none;
  }
}
</style>
