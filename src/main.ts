import {createApp} from 'vue'
import {createPinia, setActivePinia} from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import * as ElementPlusIconsVue from '@element-plus/icons-vue'

import App from './App.vue'
import router from './router'
import {useUserStore} from '@/stores/user'
import '@/styles/global.scss'
import i18n,{initLocale} from '@/i18n'
import { hasPermDirective } from '@/admin-console/api/perm.ts'
import {fetchSeoSettings} from '@/api/seo'

const app = createApp(App)
const pinia = createPinia()
setActivePinia(pinia)
const userStore = useUserStore()

for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
  app.component(key, component)
}

app.use(pinia)
app.use(i18n)
app.use(hasPermDirective)

async function bootstrap() {
    await initLocale()
    await userStore.fetchMe()
    // 预加载 SEO，供商品/类目链接生成使用
    void fetchSeoSettings()
    app.use(router)
    app.use(ElementPlus)
    await router.isReady()
    app.mount('#app')
}

void bootstrap()
