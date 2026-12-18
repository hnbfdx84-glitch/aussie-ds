<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ArrowLeft, ArrowRight, TrendCharts, Box, Star, Connection } from '@element-plus/icons-vue'
import { useGuestNavigate } from '@/composables/useGuestNavigate'
import { useProductAccess } from '@/composables/useProductAccess'
import { getMarketingCategories } from '@/api/categories.ts'
import { useI18n } from 'vue-i18n'
import { useJoinFee } from '@/composables/useJoinFee'
const { goRegister, goLogin } = useGuestNavigate()
const { isOnboardingIncomplete } = useProductAccess()
const { t } = useI18n()
const { joinFeeText } = useJoinFee()
const benefitCards = computed(() => [
  { title: t('home.benefitHighMargin'), desc: t('home.benefitHighMarginDesc'), variant: 'dark' as const, icon: TrendCharts },
  { title: t('home.benefitNoInventory'), desc: t('home.benefitNoInventoryDesc'), variant: 'mid' as const, icon: Box },
  { title: t('home.benefitLowBarrier'), desc: t('home.benefitLowBarrierDesc', { amount: `${joinFeeText.value}` }), variant: 'mid' as const, icon: Star },
  { title: t('home.benefitEasyIntegration'), desc: t('home.benefitEasyIntegrationDesc'), variant: 'mid' as const, icon: Connection },
])

// 轮播图：取展示位置为 4 的营销分类，icon 组成图片数组
const photoSlides = ref<string[]>([])

async function loadPhotoSlides() {
  try {
    const list = await getMarketingCategories(4)
    photoSlides.value = list
        .filter((item) => item.icon)
        .map((item) => item.icon as string)
  } catch {
    photoSlides.value = []
  }
}

const slideCount = computed(() => photoSlides.value.length + 1)
const slideIndex = ref(0)
const isHeroSlide = computed(() => slideIndex.value === 0)
let timer: ReturnType<typeof setInterval> | undefined

function goToSlide(index: number) {
  const count = slideCount.value
  if (count > 0) {
    slideIndex.value = ((index % count) + count) % count
  }
}

function prevSlide() {
  goToSlide(slideIndex.value - 1)
}

function nextSlide() {
  goToSlide(slideIndex.value + 1)
}

function startTimer() {
  stopTimer()
  timer = setInterval(nextSlide, 5000)
}

function stopTimer() {
  if (timer) {
    clearInterval(timer)
    timer = undefined
  }
}

onMounted(() => {
  void loadPhotoSlides()
  startTimer()
})
onUnmounted(stopTimer)
</script>

<template>
  <section class="hero" @mouseenter="stopTimer" @mouseleave="startTimer">
    <div
      class="hero__slide hero__slide--hero"
      :class="{ 'is-active': isHeroSlide }"
      :aria-hidden="isHeroSlide ? undefined : 'true'"
    >
      <div class="container hero__inner">
        <div class="hero__content">
          <h1 v-html="t('home.heroTitle')"></h1>
          <p>
            {{ t('home.heroDesc', { amount: `${joinFeeText}` }) }}
          </p>
          <div class="hero__actions">
            <template v-if="isOnboardingIncomplete">
              <el-button type="primary" size="large" class="hero__btn-solid" @click="goLogin()">
                {{ t('products.viewOnboardingProgress') }}
              </el-button>
            </template>
            <template v-else>
              <el-button type="primary" size="large" class="hero__btn-solid" @click="goRegister">
                {{ t('home.heroBecomeDistributor') }}
              </el-button>
              <el-button size="large" class="hero__btn-outline" @click="goLogin()">
                {{ t('home.heroLoginToViewPrice') }}
              </el-button>
            </template>
          </div>
        </div>
        <div class="hero__cards">
          <div
            v-for="item in benefitCards"
            :key="item.title"
            class="hero__card"
            :class="item.variant"
          >
            <el-icon :size="28" class="hero__card-icon"><component :is="item.icon" /></el-icon>
            <h3>{{ item.title }}</h3>
            <p>{{ item.desc }}</p>
          </div>
        </div>
      </div>
    </div>

    <div
      v-for="(src, i) in photoSlides"
      :key="src"
      class="hero__slide hero__slide--photo"
      :class="{ 'is-active': slideIndex === i + 1 }"
    >
      <img :src="src" alt="" />
    </div>

    <button type="button" class="hero__arrow hero__arrow--left" @click="prevSlide">
      <el-icon><ArrowLeft /></el-icon>
    </button>
    <button type="button" class="hero__arrow hero__arrow--right" @click="nextSlide">
      <el-icon><ArrowRight /></el-icon>
    </button>

    <div class="hero__dots">
      <button
        v-for="i in slideCount"
        :key="i"
        type="button"
        :class="{ active: slideIndex === i - 1 }"
        @click="goToSlide(i - 1)"
      />
    </div>
  </section>
</template>

<style scoped lang="scss">
.hero {
  position: relative;
  overflow: hidden;
  color: #fff;
  height: 410px;

  &__slide {
    transition: opacity 0.6s ease;

    &--hero {
      background: linear-gradient(
        90deg,
        var(--gradient-left) 60%,
        var(--gradient-mid) 85%,
        var(--gradient-right) 100%
      );
      padding: 64px 0;
      opacity: 0;
      pointer-events: none;

      &.is-active {
        opacity: 1;
        pointer-events: auto;
      }
    }

    &--photo {
      position: absolute;
      inset: 0;
      z-index: 1;
      opacity: 0;
      pointer-events: none;

      &.is-active {
        opacity: 1;
      }

      img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
      }
    }
  }

  &__inner {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 48px;
    align-items: center;
  }

  h1 {
    font-size: var(--font-size-lg);
    line-height: 1.2;
    margin: 0 0 16px;
  }

  &__content p {
    font-size: var(--font-size-md);
    opacity: 0.92;
    margin: 0 0 24px;
    max-width: 480px;
  }

  &__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }

  &__btn-solid {
    background: var(--accent-lime) !important;
    border-color: var(--accent-lime) !important;
    color: #000 !important;
    font-weight: 700;
  }

  &__btn-outline {
    background: transparent !important;
    border: 2px solid #fff !important;
    color: #fff !important;
  }

  &__cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  &__card {
    border-radius: 12px;
    padding: 20px;
    border: 1px solid rgba(210, 255, 64, 0.35);
    transition:
      transform 0.3s ease,
      box-shadow 0.3s ease;

    &:hover {
      transform: scale(1.03);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.15);
    }

    &-icon {
      margin-bottom: 8px;
    }

    h3 {
      margin: 0 0 8px;
      font-size: 16px;
    }

    p {
      margin: 0;
      font-size: 13px;
      opacity: 0.85;
    }

    &.dark {
      background: var(--dark-teal);
      color: var(--accent-lime);
    }

    &.mid {
      background: var(--gradient-mid);
    }
  }

  &__arrow {
    position: absolute;
    top: 50%;
    z-index: 2;
    transform: translateY(-50%);
    border: none;
    background: rgba(255, 255, 255, 0.85);
    width: 36px;
    height: 36px;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #1a1a1a;

    &--left {
      left: 16px;
    }

    &--right {
      right: 16px;
    }
  }

  &__dots {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 16px;
    z-index: 2;
    display: flex;
    justify-content: center;
    gap: 8px;

    button {
      width: 8px;
      height: 8px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.45);
      cursor: pointer;

      &.active {
        width: 22px;
        border-radius: 999px;
        background: var(--accent-lime);
      }
    }
  }
}

@media (max-width: 992px) {
  .hero {
    height: auto;
    min-height: 0;
  }

  .hero__slide--hero {
    padding: 28px 0 24px;
  }

  .hero__inner {
    grid-template-columns: 1fr;
    gap: 16px;
  }

  .hero h1 {
    font-size: 26px;
  }

  .hero__card {
    padding: 14px;
  }

  .hero__card:hover {
    transform: none;
  }

  .hero__arrow {
    display: none;
  }
}
</style>
