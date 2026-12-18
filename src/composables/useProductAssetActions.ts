import { ElLoading, ElMessage } from 'element-plus'
import { batchDownloadSkuAssets } from '@/api/products'
import { useI18n } from 'vue-i18n'
export function useProductAssetActions() {

  const { t } = useI18n()
  async function downloadProductAssets(productKey: string,sku:string='') {
    const loadingInst = ElLoading.service({
      lock: true,
      text: t('products.downloadingProduct'),
      background: 'rgba(255, 255, 255, 0.7)',
    })
    try {
      await batchDownloadSkuAssets([productKey],sku)
      ElMessage.success(t('products.productDownloadSuccess'))
    } catch {
      ElMessage.error(t('products.downloadFailedRetry'))
    } finally {
      loadingInst.close()
    }
  }

  return { downloadProductAssets }
}
