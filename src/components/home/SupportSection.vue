<script setup lang="ts">
import { Headset, User, Clock, Van } from '@element-plus/icons-vue'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useUserStore } from '@/stores/user'
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const userStore = useUserStore()
const router = useRouter()
const { goRegister } = useGuestNavigate()

const isLoggedIn = computed(() => userStore.userLogined)

const features = computed(() => [
  { title: t('support.featureTitle'), desc: t('support.featureDesc'), icon: Headset },
  { title: t('support.featureTitle'), desc: t('support.featureDesc'), icon: User },
  { title: t('support.featureTitle'), desc: t('support.featureDesc'), icon: Clock },
  { title: t('support.featureTitle'), desc: t('support.featureDesc'), icon: Van },
])


function onCtaClick() {
  if (isLoggedIn.value) {
    void router.push({ name: 'Dashboard' })
  } else {
    goRegister()
  }
}
</script>

<template>
  <section class="support">
    <div class="container">
      <div class="support__panel">
        <div class="support__decor support__decor--top" />
        <div class="support__decor support__decor--left" />
        <div class="support__decor support__decor--right" />

        <div class="support__inner">
          <div class="support__content">
            <h2>{{ t('support.title') }}</h2>
            <p>{{ t('support.description') }}</p>
          </div>

          <div class="support__features">
            <div v-for="(item, idx) in features" :key="`${item.title}-${idx}`" class="support__feature">
              <div class="support__feature-icon">
                <el-icon :size="18"><component :is="item.icon" /></el-icon>
              </div>
              <div>
                <h3>{{ item.title }}</h3>
                <p>{{ item.desc }}</p>
              </div>
            </div>
          </div>
        </div>

        <div class="support__cta-wrap">
          <el-button type="info" size="large" class="support__cta" @click="onCtaClick">
            {{ t('support.cta') }}
            <el-icon><Van /></el-icon>
          </el-button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.support {
  padding: 32px 0 56px;
  background: #f5f6fa;
}

.support__panel {
  position: relative;
  overflow: hidden;
  border-radius: 2px;
  padding: 46px 72px 86px;
  color: #fff;
  background:
    radial-gradient(circle at 10% 20%, rgba(129, 157, 255, 0.3), transparent 38%),
    radial-gradient(circle at 90% 10%, rgba(117, 255, 193, 0.15), transparent 32%),
    linear-gradient(135deg, #3540d8 0%, #2a30c8 52%, #2428b4 100%);
  box-shadow: 0 20px 40px rgba(22, 30, 120, 0.25);

  .support__decor {
    position: absolute;
    pointer-events: none;
    opacity: 0.7;
    border-color: rgba(112, 249, 172, 0.5);
  }

  .support__decor--top {
    top: 38px;
    right: 42px;
    width: 280px;
    height: 52px;
    border-top: 2px solid;
    border-right: 2px solid;
  }

  .support__decor--left {
    left: 95px;
    bottom: 86px;
    width: 370px;
    height: 74px;
    border-bottom: 2px solid;
    border-left: 2px solid;
  }

  .support__decor--right {
    right: 34px;
    bottom: 48px;
    width: 250px;
    height: 90px;
    border-right: 2px solid;
    border-bottom: 2px solid;
  }
}

.support__inner {
  display: grid;
  grid-template-columns: 1.1fr 0.9fr;
  gap: 36px;
  align-items: start;
}

.support__content {
  max-width: 540px;

  h2 {
    font-size: 24px;
    margin: 0 0 14px;
    line-height: 1.2;
    letter-spacing: 0.2px;
  }

  p {
    max-width: 510px;
    font-size: 16px;
    opacity: 0.92;
    line-height: 1.65;
    margin: 0;
  }
}

.support__features {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  align-self: start;
  padding-top: 6px;
}

.support__feature {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 72px;
  padding: 12px 14px;
  border-radius: 10px;
  background: linear-gradient(180deg, rgba(5, 95, 71, 0.98), rgba(4, 74, 57, 0.98));
  box-shadow:
    inset 0 0 0 1px rgba(126, 255, 190, 0.15),
    0 8px 18px rgba(0, 0, 0, 0.22);

  h3 {
    margin: 0;
    font-size: 14px;
    font-weight: 700;
    color: #d6ff4e;
    line-height: 1.2;
  }

  p {
    margin: 3px 0 0;
    font-size: 13px;
    color: rgba(235, 250, 245, 0.95);
  }
}

.support__feature-icon {
  width: 36px;
  height: 36px;
  flex-shrink: 0;
  border-radius: 999px;
  background: rgba(200, 255, 81, 0.18);
  color: #d6ff4e;
  display: flex;
  align-items: center;
  justify-content: center;
}

.support__cta-wrap {
  display: flex;
  justify-content: center;
  margin-top: 34px;
}

.support__cta {
  border: none;
  min-width: 320px;
  height: 46px;
  font-weight: 700;
  border-radius: 10px;
  color: #111827;
  background: #fff;
  box-shadow: 0 10px 20px rgba(16, 24, 104, 0.24);

  &:hover {
    transform: translateY(-1px);
    background: #f5f7fb;
  }
}

@media (max-width: 992px) {
  .support__panel {
    padding: 28px 22px 32px;
  }

  .support__inner {
    grid-template-columns: 1fr;
    gap: 20px;
  }

  .support__content {
    h2 {
      font-size: 24px;
    }

    p {
      font-size: 14px;
    }
  }

  .support__features {
    grid-template-columns: 1fr;
  }

  .support__cta {
    min-width: 100%;
  }

  .support__panel .support__decor {
    display: none;
  }
}
</style>
