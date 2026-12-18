import {computed, ref} from 'vue'
import {defineStore} from 'pinia'
import {fetchNoticeUnreadCount, markAllNoticesRead, markNoticeRead} from '@/api/notice'

export const useNoticeStore = defineStore('notice', () => {
  const unreadCount = ref(0)
  const loaded = ref(false)

  const hasUnread = computed(() => unreadCount.value > 0)

  async function loadUnreadCount() {
    try {
      unreadCount.value = await fetchNoticeUnreadCount()
      loaded.value = true
    } catch {
      unreadCount.value = 0
    }
  }

  async function markRead(id: number, wasUnread = true) {
    await markNoticeRead(id)
    if (wasUnread && unreadCount.value > 0) {
      unreadCount.value -= 1
    }
  }

  async function markAllRead() {
    await markAllNoticesRead()
    unreadCount.value = 0
  }

  function reset() {
    unreadCount.value = 0
    loaded.value = false
  }

  return {
    unreadCount,
    loaded,
    hasUnread,
    loadUnreadCount,
    markRead,
    markAllRead,
    reset,
  }
})
