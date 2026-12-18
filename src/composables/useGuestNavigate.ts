import {type RouteLocationRaw, useRouter} from 'vue-router'
import {useUserStore} from '@/stores/user'
import {currentOnboardingLocation} from '@/constants/onboarding'

export function useGuestNavigate() {
  const router = useRouter()
  const userStore = useUserStore()

  function resolvePath(to: RouteLocationRaw): string {
    return router.resolve(to).fullPath
  }

  const guestBrowseRoutes = new Set([
    'Home',
    'Products',
    'ProductDetail',
    'Category',
    'Pricing',
    'About',
    'HelpCenter',
    'HelpCategory',
    'HelpArticleDetail',
      'LegalPolicy',
  ])

  function navigate(to: RouteLocationRaw) {
    const name = router.resolve(to).name
    const isGuestBrowse = typeof name === 'string' && guestBrowseRoutes.has(name)

    if (userStore.isOnboardingIncomplete) {
      if (isGuestBrowse) {
        void router.push(to)
        return
      }
      void router.push(currentOnboardingLocation())
      return
    }
    if (
      userStore.isDistributorActive ||
      isGuestBrowse
    ) {
      void router.push(to)
      return
    }
    void router.push({
      name: 'Login',
      query: { redirect: resolvePath(to) },
    })
  }

  function goLogin(redirect?: string) {
    if (userStore.isOnboardingIncomplete) {
      void router.push(currentOnboardingLocation())
      return
    }
    void router.push({
      name: 'Login',
      query: redirect ? { redirect } : undefined,
    })
  }

  function goRegister() {
    const href = router.resolve({ name: 'Register' }).href
    window.open(href, '_blank', 'noopener,noreferrer')
  }

  return { navigate, goLogin, goRegister, resolvePath }
}
