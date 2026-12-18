<script setup lang="ts">
import {computed} from 'vue'
import {useRoute, useRouter} from 'vue-router'
import {useUserStore} from '@/stores/user'
import AdminMenuTreeItem from '@/admin-console/components/AdminMenuTreeItem.vue'
import BrandLogo from '@/components/BrandLogo.vue'
import {ElMessage} from 'element-plus'
import {
  DataBoard,
  Document,
  Goods,
  Headset,
  Lock,
  Money,
  Promotion,
  Setting,
  SwitchButton,
  Tickets,
  User,
} from '@element-plus/icons-vue'

const props = withDefaults(
  defineProps<{
    title?: string
  }>(),
  { title: '管理后台' },
)

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const activeMenu = computed(() => String(route.path))
const menuTree = computed(() => userStore.adminMenus)
const adminDisplayName = computed(
  () => userStore.admin?.nickname || userStore.admin?.username || '超级管理员',
)
const adminInitials = computed(() => {
  const name = adminDisplayName.value.trim()
  if (!name) return 'A'
  const parts = name.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase()
  }
  return name.slice(0, 2).toUpperCase()
})
const iconMap = {
  DataBoard,
  Goods,
  Promotion,
  Tickets,
  Document,
  Money,
  User,
  Headset,
  Lock,
  Setting,
} as const

function onSelect(index: string) {
  if (!index.startsWith('/')) return
  void router.push(index)
}

async function onLogout() {
  await userStore.adminLogout()
  ElMessage.success('已退出登录')
  void router.push({ name: 'AdminLogin' })
}
</script>

<template>
  <div class="admin-shell">
    <aside class="admin-shell__aside">
      <div class="admin-shell__logo">
        <span class="admin-shell__logo-icon">
          <BrandLogo />
        </span>
        <div class="admin-shell__logo-text">
          <strong>跨境分销后台</strong>
          <span>Admin Console</span>
        </div>
      </div>

      <el-scrollbar class="admin-shell__menu-scroll">
        <el-menu
          :default-active="activeMenu"
          unique-opened
          class="admin-shell__menu"
          background-color="transparent"
          text-color="#E2E8F0"
          active-text-color="#FFFFFF"
          @select="onSelect"
        >
          <AdminMenuTreeItem
            v-for="menu in menuTree"
            :key="menu.id ?? menu.path ?? menu.name"
            :node="menu"
            :icon-map="iconMap"
          />
        </el-menu>
      </el-scrollbar>

      <div class="admin-shell__aside-footer">
        <span class="admin-shell__avatar">{{ adminInitials }}</span>
        <div class="admin-shell__aside-user">
          <strong>{{ adminDisplayName }}</strong>
          <span>管理员</span>
        </div>
      </div>
    </aside>

    <section class="admin-shell__main">
      <header class="admin-shell__header">
        <div class="admin-shell__header-left">
          <span class="admin-shell__tenant-badge">全球商店</span>
          <h2>{{ title }}</h2>
        </div>
        <div class="admin-shell__meta">
          <span class="admin-shell__user">{{ adminDisplayName }}</span>
          <el-button type="danger" plain size="small" @click="onLogout">
            <el-icon><SwitchButton /></el-icon>
            退出登录
          </el-button>
        </div>
      </header>
      <main class="admin-shell__content">
        <slot />
      </main>
    </section>
  </div>
</template>

<style scoped lang="scss">
.admin-shell {
  display: flex;
  height: 100vh;
  overflow: hidden;
  background: #f8fafc;
  font-family: var(--font-sans);
  color: var(--text-primary);

  &__aside {
    width: 248px;
    background:
      radial-gradient(980px 240px at -8% -8%, rgba(59, 130, 246, 0.28), transparent 58%),
      radial-gradient(720px 320px at 120% 108%, rgba(79, 70, 229, 0.18), transparent 52%),
      linear-gradient(180deg, #162033 0%, #0f172a 46%, #0b1220 100%);
    color: #e2e8f0;
    display: flex;
    flex-direction: column;
    border-right: 1px solid rgba(148, 163, 184, 0.1);
  }

  &__logo {
    padding: 18px 16px;
    color: #fff;
    display: flex;
    align-items: center;
    gap: 10px;
    flex-shrink: 0;
  }

  &__logo-icon {
    width:60px;
    height: 60px;
    border-radius: 10px;
    overflow: hidden;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__logo-text {
    display: flex;
    flex-direction: column;
    min-width: 0;
    line-height: 1.2;

    strong {
      font-size: 14px;
      font-weight: 600;
      color: #fff;
    }

    span {
      margin-top: 2px;
      font-size: 11px;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.48);
    }
  }

  &__menu-scroll {
    flex: 1;
    min-height: 0;
    padding: 4px 0 8px;

    :deep(.el-scrollbar__bar.is-vertical) {
      width: 3px;
    }

    :deep(.el-scrollbar__thumb) {
      background: rgba(148, 163, 184, 0.22);
      border-radius: 999px;
    }
  }

  &__menu {
    border-right: none;
    background: transparent;
    padding: 0 10px;
    --el-menu-bg-color: transparent;
    --el-menu-hover-bg-color: transparent;
    --el-menu-text-color: #e2e8f0;
    --el-menu-active-color: #ffffff;

    :deep(.el-menu-item),
    :deep(.el-sub-menu__title) {
      display: flex;
      align-items: center;
      height: 40px;
      line-height: 40px;
      margin: 2px 0;
      padding: 0 10px !important;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.82);
      transition: background-color 0.15s ease, color 0.15s ease;
    }

    :deep(.el-menu-item .el-icon),
    :deep(.el-sub-menu__title .el-icon:not(.el-sub-menu__icon-arrow)) {
      width: 26px;
      height: 26px;
      margin-right: 8px;
      border-radius: 7px;
      background: rgba(255, 255, 255, 0.06);
      color: rgba(255, 255, 255, 0.78);
      font-size: 14px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    :deep(.admin-menu-label) {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    :deep(.el-menu-item:hover),
    :deep(.el-sub-menu__title:hover) {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }

    :deep(.el-menu-item:hover .el-icon),
    :deep(.el-sub-menu__title:hover .el-icon:not(.el-sub-menu__icon-arrow)) {
      color: #fff;
      background: rgba(255, 255, 255, 0.12);
    }

    :deep(.el-sub-menu) {
      margin: 2px 0;
      border-radius: 10px;
    }

    :deep(.el-sub-menu.is-opened) {
      background: rgba(15, 23, 42, 0.62);
      padding-bottom: 4px;
    }

    :deep(.el-sub-menu.is-opened > .el-sub-menu__title) {
      color: #fff;
      background: transparent;
    }

    :deep(.el-sub-menu.is-opened > .el-sub-menu__title .el-icon:not(.el-sub-menu__icon-arrow)) {
      color: #fff;
      background: linear-gradient(135deg, #3b82f6, #4f46e5);
    }

    :deep(.el-sub-menu.is-active > .el-sub-menu__title) {
      color: #fff;
    }

    :deep(.el-menu-item.is-active) {
      background: linear-gradient(90deg, #2563eb 0%, #4f46e5 100%);
      color: #fff;
    }

    :deep(.el-menu-item.is-active .el-icon) {
      color: #fff;
      background: rgba(255, 255, 255, 0.18);
    }

    :deep(.el-sub-menu .el-menu) {
      background: transparent;
      padding: 0 0 2px;
      margin: 0;
    }

    :deep(.el-sub-menu .el-menu-item) {
      height: 34px;
      line-height: 34px;
      margin: 1px 6px 1px 12px;
      padding-left: 34px !important;
      font-size: 12px;
      color: rgba(255, 255, 255, 0.62);
      position: relative;
    }

    :deep(.el-sub-menu .el-menu-item::before) {
      content: '';
      position: absolute;
      left: 18px;
      top: 50%;
      width: 4px;
      height: 4px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.28);
      transform: translateY(-50%);
    }

    :deep(.el-sub-menu .el-menu-item:hover) {
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
    }

    :deep(.el-sub-menu .el-menu-item.is-active) {
      background: rgba(59, 130, 246, 0.22);
      color: #fff;
      font-weight: 600;
    }

    :deep(.el-sub-menu .el-menu-item.is-active::before) {
      width: 6px;
      height: 6px;
      background: #93c5fd;
    }

    :deep(.el-sub-menu__icon-arrow) {
      color: rgba(255, 255, 255, 0.38);
      font-size: 11px;
      margin-top: 0;
      right: 10px;
      width: auto;
      height: auto;
      background: transparent !important;
    }

    :deep(.el-sub-menu.is-opened > .el-sub-menu__title .el-sub-menu__icon-arrow) {
      color: rgba(255, 255, 255, 0.72);
    }
  }

  &__aside-footer {
    flex-shrink: 0;
    margin: 8px 12px 14px;
    padding: 8px 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    border-radius: 10px;
    background: rgba(15, 23, 42, 0.45);
    border: 1px solid rgba(255, 255, 255, 0.08);
  }

  &__avatar {
    width: 30px;
    height: 30px;
    border-radius: 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #3b82f6, #4f46e5);
    color: #fff;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.02em;
    flex-shrink: 0;
  }

  &__aside-user {
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.25;

    strong {
      font-size: 12px;
      font-weight: 600;
      color: #fff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    span {
      font-size: 11px;
      color: rgba(255, 255, 255, 0.48);
    }
  }

  &__main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    height: 100vh;
    overflow: hidden;
  }

  &__header {
    height: 64px;
    flex-shrink: 0;
    background: #fff;
    border-bottom: 1px solid #e2e8f0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 24px;

    h2 {
      margin: 0;
      font-size: var(--font-size-lg);
      color: var(--text-primary);
      font-weight: 600;
      font-family: var(--font-sans);
    }
  }

  &__content {
    flex: 1;
    min-height: 0;
    padding: 24px;
    /* 内容区比视口高时整体滚动：此前被 .admin-shell 的 overflow: hidden 裁掉，页面底部内容无法查看 */
    overflow-y: auto;
  }

  &__header-left {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  &__tenant-badge {
    padding: 4px 12px;
    border-radius: 999px;
    font-size: var(--font-size-xs);
    font-weight: 700;
    color: #2563eb;
    background: #eff6ff;
  }

  &__meta {
    color: #64748b;
    font-size: 14px;
    display: flex;
    align-items: center;
    gap: 12px;
  }

  &__user {
    color: #475569;
    font-weight: 500;
    gap: 12px;
  }

  &__role {
    color: #475569;
    padding: 4px 10px;
    border-radius: 999px;
    background: #f1f5f9;
  }

  &__logout {
    padding-left: 0;
  }
}
</style>
