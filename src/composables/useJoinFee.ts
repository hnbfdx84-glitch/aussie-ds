import { computed, ref } from 'vue'
import { fetchJoinFee } from '@/api/joinFee'
import { DISTRIBUTOR_ENTRY_FEE_AUD } from '@/constants/onboarding'

const joinFee = ref(DISTRIBUTOR_ENTRY_FEE_AUD)
let started = false

function ensureLoaded() {
  if (started) return
  started = true
  void fetchJoinFee().then((amount) => {
    joinFee.value = amount
  })
}

/** 入驻费展示：先显示默认 19.9，配置返回后更新 */
export function useJoinFee() {
  ensureLoaded()
  const joinFeeText = computed(() => joinFee.value.toFixed(2))
  return { joinFee, joinFeeText }
}
