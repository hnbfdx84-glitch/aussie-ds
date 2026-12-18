<script setup lang="ts">
import { computed } from 'vue'
import { useUserStore } from '@/stores/user'
import HeroBanner from '@/components/home/HeroBanner.vue'
import CategoryNav from '@/components/home/CategoryNav.vue'
import TopRanking from '@/components/home/TopRanking.vue'
import SupportSection from '@/components/home/SupportSection.vue'
import HomeLoggedIn from '@/components/home/HomeLoggedIn.vue'
import FootprintRecommend from '@/components/home/FootprintRecommend.vue'

const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isDistributorActive)
</script>

<template>
  <div class="home-page">
    <template v-if="!isLoggedIn">
      <HeroBanner />
      <CategoryNav />
      <TopRanking />
      <SupportSection />
      <FootprintRecommend />
    </template>
    <HomeLoggedIn v-else />
  </div>
</template>

<style scoped lang="scss">
.home-page {
  background: #f5f6fa;
}
</style>
