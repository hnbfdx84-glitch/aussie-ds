<script setup lang="ts">
import {onMounted, ref, watch} from 'vue'
import {useI18n} from 'vue-i18n'
import {Document} from '@element-plus/icons-vue'
import {fetchMyNotices, type MallNotice} from '@/api/notice'
import {useNoticeStore} from '@/stores/notice'
import {sanitizeHtml} from '@/utils/sanitizeHtml'
import FileViewer from '@/components/file/FileViewer.vue'

const {t, locale} = useI18n()
const noticeStore = useNoticeStore()

const loading = ref(false)
const notices = ref<MallNotice[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 10
const expandedId = ref<number | null>(null)
const fileViewerVisible = ref(false)
const fileViewerFiles = ref<string[]>([])
const fileViewerIndex = ref(0)

const IMAGE_EXT = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.svg']

function fileNameFromUrl(url: string) {
  try {
    const path = new URL(url, window.location.origin).pathname
    return decodeURIComponent(path.split('/').pop() || '') || t('dashboard.noticeAttachments')
  } catch {
    const name = decodeURIComponent(url.split('?')[0].split('/').pop() || '')
    return name || t('dashboard.noticeAttachments')
  }
}

function isImageUrl(url?: string) {
  if (!url) return false
  const path = url.split('?')[0].toLowerCase()
  return IMAGE_EXT.some((ext) => path.endsWith(ext))
}

function openAttachments(urls: string[] | undefined, index: number) {
  if (!urls?.length) return
  fileViewerFiles.value = urls
  fileViewerIndex.value = index
  fileViewerVisible.value = true
}

function onContentClick(event: MouseEvent) {
  const target = event.target
  if (!(target instanceof HTMLImageElement) || !target.src) return
  event.preventDefault()
  const container = event.currentTarget
  if (!(container instanceof HTMLElement)) return
  const images = Array.from(container.querySelectorAll('img')).filter((img) => img.src)
  const urls = images.map((img) => img.src)
  const index = images.indexOf(target)
  openAttachments(urls, index >= 0 ? index : 0)
}

function formatPublishedAt(iso?: string) {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  const seconds = String(date.getSeconds()).padStart(2, '0')
  return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`
}

function sourceLabel(source?: number) {
  return source === 2 ? t('dashboard.noticeSourceSystem') : t('dashboard.noticeSourceManual')
}

function previewText(html?: string) {
  if (!html) return ''
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
}

async function loadNotices() {
  loading.value = true
  try {
    const result = await fetchMyNotices(page.value, pageSize)
    notices.value = result.list
    total.value = result.total
    await noticeStore.loadUnreadCount()
  } catch {
    notices.value = []
    total.value = 0
  } finally {
    loading.value = false
  }
}

async function toggleNotice(notice: MallNotice) {
  if (expandedId.value === notice.id) {
    expandedId.value = null
    return
  }
  expandedId.value = notice.id
  if (!notice.readStatus) {
    try {
      await noticeStore.markRead(notice.id, true)
      notice.readStatus = true
    } catch {
      // 列表仍可阅读，角标下次刷新
    }
  }
}

async function handleMarkAllRead() {
  if (!noticeStore.hasUnread) return
  try {
    await noticeStore.markAllRead()
    notices.value = notices.value.map((item) => ({...item, readStatus: true}))
  } catch {
    // 接口错误由 request 拦截器提示
  }
}

onMounted(() => {
  void loadNotices()
})

watch(locale, () => {
  void loadNotices()
})
</script>

<template>
  <div class="messages-panel" v-loading="loading">
    <div class="messages-panel__head">
      <div>
        <h3>{{ t('dashboard.messageCenter') }}</h3>
        <p>{{ t('dashboard.systemNotificationDesc') }}</p>
      </div>
      <el-button
        v-if="noticeStore.hasUnread"
        text
        type="primary"
        @click="handleMarkAllRead"
      >
        {{ t('dashboard.markAllRead') }}
      </el-button>
    </div>

    <div v-if="notices.length" class="messages-panel__list">
      <article
        v-for="msg in notices"
        :key="msg.id"
        class="messages-panel__item"
        :class="{
          'is-unread': !msg.readStatus,
          'is-expanded': expandedId === msg.id,
        }"
        @click="toggleNotice(msg)"
      >
        <div class="messages-panel__item-head">
          <span class="messages-panel__unread-dot" :class="{ 'is-on': !msg.readStatus }" />
          <strong>{{ msg.title }}</strong>
          <el-tag size="small" :type="msg.source === 2 ? 'success' : 'info'">
            {{ sourceLabel(msg.source) }}
          </el-tag>
          <el-tag v-if="msg.pinned" size="small" type="warning">{{ t('dashboard.pinned') }}</el-tag>
          <span v-if="msg.attachments?.length" class="messages-panel__attach-hint">
            {{ t('dashboard.noticeAttachmentCount', { count: msg.attachments.length }) }}
          </span>
          <time>{{ formatPublishedAt(msg.publishedAt) }}</time>
        </div>
        <p
          v-if="expandedId !== msg.id && previewText(msg.content)"
          class="messages-panel__preview"
        >
          {{ previewText(msg.content) }}
        </p>
        <div
          v-if="expandedId === msg.id && msg.content"
          class="messages-panel__content"
          v-html="sanitizeHtml(msg.content)"
          @click.stop="onContentClick"
        />
        <div
          v-if="expandedId === msg.id && msg.attachments?.length"
          class="messages-panel__attachments"
          @click.stop
        >
          <p class="messages-panel__attachments-label">{{ t('dashboard.noticeAttachments') }}</p>
          <div class="messages-panel__attachments-list">
            <button
              v-for="(fileUrl, idx) in msg.attachments"
              :key="`${fileUrl}-${idx}`"
              type="button"
              class="messages-panel__file"
              :title="fileNameFromUrl(fileUrl)"
              @click="openAttachments(msg.attachments, idx)"
            >
              <img
                v-if="isImageUrl(fileUrl)"
                :src="fileUrl"
                :alt="fileNameFromUrl(fileUrl)"
                class="messages-panel__file-image"
              />
              <div v-else class="messages-panel__file-doc">
                <el-icon :size="22"><Document /></el-icon>
                <span>{{ fileNameFromUrl(fileUrl) }}</span>
              </div>
            </button>
          </div>
        </div>
      </article>
    </div>
    <p v-else class="messages-panel__empty">{{ t('dashboard.noMessages') }}</p>

    <div v-if="total > pageSize" class="dashboard-orders-pager">
      <span class="dashboard-orders-pager__total">{{ t('dashboard.totalRecords', { total }) }}</span>
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        layout="prev, pager, next"
        :total="total"
        background
        @current-change="loadNotices"
      />
    </div>
    <FileViewer
      v-model="fileViewerVisible"
      :file-array="fileViewerFiles"
      :initial-index="fileViewerIndex"
    />
  </div>
</template>

<style scoped lang="scss">
.messages-panel {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 16px;

  &__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 20px;

    h3 {
      margin: 0 0 4px;
    }

    p {
      margin: 0;
      font-size: 13px;
      color: #9ca3af;
    }
  }

  &__list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  &__item {
    padding: 14px 16px;
    border: 1px solid #eef0f4;
    border-radius: 10px;
    background: #fafbfc;
    cursor: pointer;
  }

  &__item.is-unread {
    background: #fff;
    border-color: #e5e7eb;
  }

  &__item-head {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;

    strong {
      flex: 1;
      min-width: 0;
      font-size: 14px;
      color: #111827;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    time {
      flex-shrink: 0;
      font-size: 12px;
      color: #9ca3af;
      white-space: nowrap;
    }
  }

  &__attach-hint {
    flex-shrink: 0;
    font-size: 12px;
    color: #6b7280;
    white-space: nowrap;
  }

  &__unread-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex-shrink: 0;
    background: transparent;

    &.is-on {
      background: #ef4444;
    }
  }

  &__preview {
    margin: 6px 0 0 16px;
    font-size: 13px;
    color: #9ca3af;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &__content {
    margin-top: 10px;
    margin-left: 16px;
    font-size: 13px;
    line-height: 1.7;
    color: #4b5563;
    cursor: default;

    :deep(img) {
      display: block;
      max-width: 100% !important;
      width: auto !important;
      max-height: 240px;
      height: auto !important;
      margin: 8px 0;
      object-fit: contain;
      border-radius: 8px;
      cursor: zoom-in;
    }

    :deep(p) {
      margin: 0 0 8px;
    }
  }

  &__attachments {
    margin: 12px 0 0 16px;
    cursor: default;
  }

  &__attachments-label {
    margin: 0 0 8px;
    font-size: 13px;
    color: #6b7280;
  }

  &__attachments-list {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  &__file {
    display: block;
    padding: 0;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    background: #fff;
    overflow: hidden;
    cursor: pointer;
  }

  &__file-image {
    display: block;
    width: 88px;
    height: 88px;
    object-fit: cover;
  }

  &__file-doc {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 4px;
    width: 88px;
    height: 88px;
    padding: 8px;
    font-size: 11px;
    color: #4b5563;
    word-break: break-all;
  }

  &__empty {
    margin: 24px 0 8px;
    text-align: center;
    color: #9ca3af;
    font-size: 14px;
  }
}

.dashboard-orders-pager {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
}

.dashboard-orders-pager__total {
  font-size: 14px;
  color: #64748b;
}
</style>
