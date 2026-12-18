<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { Close, Headset } from '@element-plus/icons-vue'
import SupportTicketForm from './SupportTicketForm.vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const open = ref(false)

function toggle() {
  open.value = !open.value
}

function close() {
  open.value = false
}

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && open.value) close()
}

onMounted(() => {
  window.addEventListener('keydown', onKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
})
</script>

<template>
  <Teleport to="body">
    <div class="support-float" :class="{ 'support-float--open': open }">
      <Transition name="support-panel">
        <div v-if="open" class="support-float__panel" role="dialog" aria-labelledby="support-float-title">
          <header class="support-float__header">
            <div class="support-float__avatar">
              <el-icon :size="20"><Headset /></el-icon>
              <span class="support-float__online" aria-hidden="true" />
            </div>
            <div class="support-float__heading">
              <h3 id="support-float-title">{{ t('support.floatTitle') }}</h3>
              <p>{{ t('support.responseTime') }}</p>
            </div>
            <button type="button" class="support-float__close" :aria-label="t('support.close')" @click="close">
              <el-icon :size="16"><Close /></el-icon>
            </button>
          </header>

          <div class="support-float__body">
            <SupportTicketForm
                compact
                show-actions
                :submit-text="t('support.submitTicket')"
                @submitted="close"
            />
            <p class="support-float__hint">{{ t('support.contactViaEmail') }}</p>
          </div>
        </div>
      </Transition>
      <button
          type="button"
          class="support-float__fab"
          :aria-expanded="open"
          :aria-label="open ? t('support.closeSupport') : t('support.openSupport')"
          @click="toggle"
      >
        <span v-if="!open" class="support-float__pulse" aria-hidden="true" />
        <span class="support-float__fab-icon">
          <el-icon :size="20">
            <Close v-if="open" />
            <Headset v-else />
          </el-icon>
        </span>
        <span v-if="!open" class="support-float__fab-text">{{ t('support.floatTitle') }}</span>
      </button>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.support-float {
  position: fixed;
  z-index: 1090;
  right: 24px;
  bottom: calc(24px + env(safe-area-inset-bottom, 0px));
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 12px;
  pointer-events: none;

  & > * {
    pointer-events: auto;
  }
}

.support-float__panel {
  width: 360px;
  max-width: calc(100vw - 32px);
  max-height: min(640px, calc(100vh - 120px));
  display: flex;
  flex-direction: column;
  overflow: hidden;
  border-radius: 16px;
  background: #fff;
  box-shadow:
    0 18px 48px rgba(20, 27, 46, 0.16),
    0 2px 8px rgba(40, 38, 199, 0.08);
  border: 1px solid rgba(40, 38, 199, 0.08);
}

.support-float__header {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 16px 16px 14px;
  color: #fff;
  background: linear-gradient(135deg, var(--gradient-left) 0%, var(--primary-blue) 48%, var(--gradient-mid) 100%);
}

.support-float__avatar {
  position: relative;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: rgba(255, 255, 255, 0.16);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
}

.support-float__online {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent-lime);
  box-shadow: 0 0 0 2px rgba(40, 38, 199, 0.85);
}

.support-float__heading {
  min-width: 0;
  flex: 1;

  h3 {
    margin: 0;
    font-size: var(--font-size-md);
    font-weight: 700;
    line-height: 1.25;
  }

  p {
    margin: 4px 0 0;
    font-size: var(--font-size-xs);
    opacity: 0.82;
    line-height: 1.3;
  }
}

.support-float__close {
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 8px;
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
  transition: background 0.18s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.22);
  }
}

.support-float__body {
  padding: 16px 16px 18px;
  overflow: auto;
}

.support-float__hint {
  margin: 10px 0 0;
  text-align: center;
  font-size: var(--font-size-xs);
  color: #8b90a0;
  line-height: 1.4;
}

.support-float__fab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  padding: 0 18px 0 8px;
  border: 0;
  border-radius: 999px;
  color: #fff;
  font-size: var(--font-size-sm);
  font-weight: 600;
  font-family: inherit;
  cursor: pointer;
  background: linear-gradient(135deg, var(--primary-blue), var(--gradient-mid));
  box-shadow:
    0 10px 24px rgba(40, 38, 199, 0.32),
    0 2px 6px rgba(20, 27, 46, 0.12);
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    padding 0.18s ease;

  &:hover {
    transform: translateY(-2px);
    box-shadow:
      0 14px 28px rgba(40, 38, 199, 0.38),
      0 2px 6px rgba(20, 27, 46, 0.12);
  }

  &:active {
    transform: translateY(0);
  }
}

.support-float__pulse {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: 0 0 0 0 rgba(40, 38, 199, 0.45);
  animation: support-pulse 2.4s ease-out infinite;
  pointer-events: none;
}

.support-float--open .support-float__fab {
  width: 48px;
  padding: 0;
  justify-content: center;
  background: #fff;
  color: var(--primary-blue);
  box-shadow:
    0 8px 20px rgba(20, 27, 46, 0.12),
    0 0 0 1px rgba(40, 38, 199, 0.12);
}

.support-float__fab-icon {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.16);
}

.support-float--open .support-float__fab-icon {
  background: rgba(40, 38, 199, 0.1);
}

.support-panel-enter-active,
.support-panel-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.22s ease;
}

.support-panel-enter-from,
.support-panel-leave-to {
  opacity: 0;
  transform: translateY(12px) scale(0.96);
}

@keyframes support-pulse {
  0% {
    box-shadow: 0 0 0 0 rgba(40, 38, 199, 0.4);
  }
  70% {
    box-shadow: 0 0 0 12px rgba(40, 38, 199, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(40, 38, 199, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .support-float__pulse {
    animation: none;
  }

  .support-panel-enter-active,
  .support-panel-leave-active {
    transition: none;
  }
}

@media (max-width: 768px) {
  .support-float {
    right: 16px;
    bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  }

  .support-float__panel {
    width: calc(100vw - 32px);
  }

  .support-float__fab-text {
    display: none;
  }

  .support-float__fab {
    width: 48px;
    height: 48px;
    padding: 0;
    justify-content: center;
  }

  .support-float__fab-icon {
    width: 48px;
    height: 48px;
    background: transparent;
  }
}
</style>
