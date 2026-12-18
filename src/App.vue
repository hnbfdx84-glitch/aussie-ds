<script setup lang="ts">
import {computed, onMounted, onUnmounted, ref} from 'vue'
import { RouterView } from 'vue-router'
import { useI18n } from 'vue-i18n'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import en from 'element-plus/es/locale/lang/en'
import { ElConfigProvider, ElMessage } from 'element-plus'


const { locale, t } = useI18n()
const offline = ref(typeof navigator !== 'undefined' && !navigator.onLine)

const elLocale = computed(() => {
  return locale.value === 'en-US' ? en : zhCn
})

function onOffline() {
  offline.value = true
}

function onOnline() {
  offline.value = false
  ElMessage.success(t('common.backOnline'))
}

onMounted(() => {
  window.addEventListener('offline', onOffline)
  window.addEventListener('online', onOnline)
})

onUnmounted(() => {
  window.removeEventListener('offline', onOffline)
  window.removeEventListener('online', onOnline)
})

</script>

<template>
  <el-config-provider :locale="elLocale">
    <div v-if="offline" class="net-offline" role="status">{{ t('common.offline') }}</div>
    <RouterView />
  </el-config-provider>
</template>

<style>
.net-offline {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 4000;
  padding: calc(10px + env(safe-area-inset-top, 0px)) 16px 10px;
  background: #b42318;
  color: #fff;
  text-align: center;
  font-size: 14px;
  line-height: 1.4;
}
</style>
