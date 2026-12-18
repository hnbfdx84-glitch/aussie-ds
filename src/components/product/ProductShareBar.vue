<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage } from 'element-plus'
import { Share } from '@element-plus/icons-vue'
import {
  buildProductSharePayload,
  openShareWindow,
  facebookShareUrl,
  twitterShareUrl,
  linkedInShareUrl,
  whatsAppShareUrl,
  pinterestShareUrl,
  redditShareUrl,
  tikTokShareHint,
} from '@/utils/productShare'
import { copyToClipboard } from '@/utils/clipboard'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const props = withDefaults(
  defineProps<{
    name: string
    sku?: string
    supplyPrice?: string
    retailPrice?: string
    description?: string
    imageUrls: string[]
    /** 图库外独立展示时不显示顶部分隔线 */
    standalone?: boolean
  }>(),
  { standalone: false },
)

/** Simple Icons 官方品牌路径，viewBox 均为 0 0 24 24 */
const shareIconPaths = {
  facebook:
    'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036c-.821 0-1.631.16-1.631 1.767v2.204h3.285l-.438 3.667h-2.847v7.98H9.101z',
  instagram:
    'M12 0C8.74 0 8.333.015 7.053.072 5.775.132 4.905.333 4.14.63c-.789.306-1.459.717-2.126 1.384S.935 3.35.63 4.14C.333 4.905.131 5.775.072 7.053.012 8.333 0 8.74 0 12s.015 3.667.072 4.947c.06 1.277.261 2.148.558 2.913.306.788.717 1.459 1.384 2.126.667.666 1.336 1.079 2.126 1.385.766.296 1.636.499 2.913.558C8.333 23.988 8.74 24 12 24s3.667-.015 4.947-.072c1.277-.06 2.148-.262 2.913-.558.788-.306 1.459-.718 2.126-1.385.666-.667 1.079-1.335 1.385-2.126.296-.765.499-1.636.558-2.913.06-1.28.072-1.687.072-4.947s-.015-3.667-.072-4.947c-.06-1.277-.262-2.149-.558-2.913-.306-.789-.718-1.459-1.385-2.126C21.319 1.347 20.651.935 19.86.63c-.765-.297-1.636-.499-2.913-.558C15.667.012 15.26 0 12 0zm0 2.16c3.203 0 3.585.016 4.85.071 1.17.055 1.805.249 2.227.415.562.217.96.477 1.382.896.419.42.679.819.896 1.381.164.422.36 1.057.413 2.227.057 1.266.07 1.646.07 4.85s-.015 3.585-.074 4.85c-.061 1.17-.256 1.805-.421 2.227-.224.562-.479.96-.899 1.382-.419.419-.824.679-1.38.896-.42.164-1.065.36-2.235.413-1.274.057-1.649.07-4.859.07-3.211 0-3.586-.015-4.859-.074-1.171-.061-1.816-.256-2.236-.421-.569-.224-.96-.479-1.379-.899-.421-.419-.69-.824-.9-1.38-.165-.42-.359-1.065-.42-2.235-.045-1.26-.061-1.649-.061-4.844 0-3.196.016-3.586.061-4.861.061-1.17.255-1.814.42-2.234.21-.57.479-.96.9-1.381.419-.419.81-.689 1.379-.898.42-.166 1.051-.361 2.221-.421 1.275-.045 1.65-.06 4.859-.06l.045.03zm0 3.678a6.162 6.162 0 1 0 0 12.324 6.162 6.162 0 0 0 0-12.324zM12 16a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm7.846-10.405a1.44 1.44 0 1 0 0 2.881 1.44 1.44 0 0 0 0-2.881z',
  tiktok:
    'M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.11-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z',
  twitter:
    'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z',
  linkedin:
    'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-1.852 1.71-1.852 3.037v5.569h-3.554V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z',
  whatsapp:
    'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.435 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z',
  pinterest:
    'M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.174-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.663.967-2.911 2.168-2.911 1.024 0 1.518.769 1.518 1.688 0 1.029-.653 2.567-.992 3.992-.285 1.193.6 2.165 1.775 2.165 2.128 0 3.768-2.245 3.768-5.487 0-2.861-2.063-4.869-5.008-4.869-3.41 0-5.409 2.562-5.409 5.199 0 1.033.394 2.143.889 2.741.099.12.112.225.085.345-.09.375-.293 1.199-.334 1.363-.053.225-.172.271-.401.165-1.495-.69-2.433-2.878-2.433-4.646 0-3.776 2.748-7.252 7.92-7.252 4.158 0 7.392 2.967 7.392 6.923 0 4.135-2.607 7.462-6.233 7.462-1.214 0-2.354-.629-2.758-1.379l-.749 2.848c-.269 1.045-1.004 2.352-1.498 3.146 1.123.345 2.306.535 3.55.535 6.607 0 11.985-5.365 11.985-11.987C23.97 5.39 18.592.026 11.985.026L12.017 0z',
  reddit:
    'M12 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0zm5.01 4.744c.688 0 1.25.558 1.25 1.25a1.25 1.25 0 0 1-2.498.056l-2.597-.547-.8 3.747c1.824.07 3.48.632 4.674 1.488.308-.309.73-.491 1.207-.491.968 0 1.754.786 1.754 1.754 0 .716-.435 1.333-1.01 1.614a3.111 3.111 0 0 1 .042.52c0 2.694-3.13 4.87-7.004 4.87-3.874 0-7.004-2.176-7.004-4.87 0-.183.015-.366.043-.534A1.748 1.748 0 0 1 4.028 12c0-.968.786-1.754 1.754-1.754.463 0 .898.196 1.207.49 1.207-.883 2.878-1.43 4.744-1.487l.885-4.182a.342.342 0 0 1 .14-.197.35.35 0 0 1 .238-.042l2.906.617a1.214 1.214 0 0 1 1.108-.701zM9.25 12C8.561 12 8 12.562 8 13.25c0 .687.561 1.248 1.25 1.248.687 0 1.248-.561 1.248-1.249 0-.688-.561-1.249-1.249-1.249zm5.5 0c-.687 0-1.248.561-1.248 1.25 0 .687.561 1.248 1.249 1.248.688 0 1.249-.561 1.249-1.249 0-.687-.562-1.249-1.25-1.249zm-5.466 3.99a.327.327 0 0 0-.231.094.33.33 0 0 0 0 .463c.842.842 2.484.913 2.961.913.477 0 2.105-.056 2.961-.913a.361.361 0 0 0 .029-.463.33.33 0 0 0-.464 0c-.547.533-1.684.73-2.512.73-.832 0-1.971-.196-2.503-.73a.326.326 0 0 0-.232-.095z',
} as const

const shareTargets = [
  { key: 'facebook', label: 'Facebook', class: 'share-btn--fb' },
  { key: 'instagram', label: 'Instagram', class: 'share-btn--ig' },
  { key: 'tiktok', label: 'TikTok', class: 'share-btn--tt' },
  { key: 'twitter', label: 'X', class: 'share-btn--x' },
  { key: 'linkedin', label: 'LinkedIn', class: 'share-btn--in' },
  { key: 'whatsapp', label: 'WhatsApp', class: 'share-btn--wa' },
  { key: 'pinterest', label: 'Pinterest', class: 'share-btn--pin' },
  { key: 'reddit', label: 'Reddit', class: 'share-btn--rd' },
] as const

const payload = computed(() =>
  buildProductSharePayload({
    name: props.name,
    sku: props.sku,
    supplyPrice: props.supplyPrice,
    retailPrice: props.retailPrice,
    description: props.description,
    imageUrls: props.imageUrls,
    pageUrl: typeof window !== 'undefined' ? window.location.href : '',
  }),
)

async function onShare(key: (typeof shareTargets)[number]['key']) {
  const p = payload.value

  switch (key) {
    case 'facebook':
      openShareWindow(facebookShareUrl(p.url))
      break
    case 'twitter':
      openShareWindow(twitterShareUrl(p.shortText, p.url))
      break
    case 'linkedin':
      openShareWindow(linkedInShareUrl(p.url))
      break
    case 'whatsapp':
      openShareWindow(whatsAppShareUrl(`${p.shortText}\n${p.url}`))
      break
    case 'pinterest':
      if (p.image) {
        openShareWindow(pinterestShareUrl(p.url, p.image, p.shortText))
      } else {
        ElMessage.warning(t('products.noImageToShare'))
      }
      break
    case 'reddit':
      openShareWindow(redditShareUrl(p.shortText, p.url))
      break
    case 'instagram':
      await copyPack()
      ElMessage.info(t('products.instagramHint'))
      break
    case 'tiktok':
      await copyToClipboard(tikTokShareHint(p.shortText, p.url))
      ElMessage.info(t('products.tiktokHint'))
      break
  }
}

async function copyPack() {
  await copyToClipboard(payload.value.text)
}

async function nativeShare() {
  const p = payload.value
  if (navigator.share) {
    try {
      await navigator.share({
        title: p.shortText,
        text: p.text,
        url: p.url,
      })
      return
    } catch {
      // user cancelled
    }
  }
  await copyPack()
  ElMessage.success(t('products.shareCopied'))
}
</script>

<template>
  <div class="product-share" :class="{ 'product-share--standalone': standalone }">
    <span class="product-share__label">{{ t('products.shareLabel') }}</span>
    <button
      v-for="item in shareTargets"
      :key="item.key"
      type="button"
      class="product-share__btn"
      :class="item.class"
      :title="item.label"
      @click="onShare(item.key)"
    >
      <svg class="product-share__logo" viewBox="0 0 24 24" aria-hidden="true">
        <path :d="shareIconPaths[item.key]" fill="currentColor" />
      </svg>
    </button>
    <button type="button" class="product-share__btn share-btn--more" :title="t('products.systemShare')" @click="nativeShare">
      <el-icon><Share /></el-icon>
    </button>
  </div>
</template>

<style scoped lang="scss">
.product-share {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid #eef0f4;

  &--standalone {
    margin-top: 0;
    padding: 14px 16px;
    border-top: none;
    background: #fff;
    border: 1px solid #e5e7eb;
    border-radius: 12px;
  }

  &__label {
    font-size: 14px;
    color: #6b7280;
    font-weight: 500;
  }

  &__btn {
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 50%;
    cursor: pointer;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #fff;
    font-size: 16px;
    transition: transform 0.2s ease, box-shadow 0.2s ease;

    &:hover {
      transform: translateY(-2px);
      box-shadow: 0 6px 14px rgba(0, 0, 0, 0.18);
    }
  }

  &__logo {
    width: 18px;
    height: 18px;
    display: block;
    flex-shrink: 0;
  }
}

.share-btn--fb {
  background: #1877f2;

  .product-share__logo {
    transform: translateX(1px);
  }
}

.share-btn--ig {
  background: linear-gradient(45deg, #f58529, #dd2a7b, #8134af);
}

.share-btn--tt {
  background: #010101;
}

.share-btn--x {
  background: #111827;
}

.share-btn--in {
  background: #0a66c2;
}

.share-btn--wa {
  background: #25d366;
}

.share-btn--pin {
  background: #e60023;
}

.share-btn--rd {
  background: #ff4500;
}

.share-btn--more {
  background: #374151;
}
</style>
