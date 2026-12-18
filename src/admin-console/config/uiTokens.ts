export const adminUiTokens = {
  color: {
    pageBg: '#F8FAFC',
    sidebarBg: '#0F172A',
    primary: '#2563EB',
    primarySoft: '#3B82F6',
    border: '#E2E8F0',
    textPrimary: '#1E293B',
    textSecondary: '#475569',
    textMuted: '#94A3B8',
  },
  radius: {
    card: 12,
    modal: 16,
    control: 8,
  },
  shadow: {
    card: '0 1px 3px rgba(15,23,42,0.08)',
    modal: '0 25px 50px rgba(0,0,0,0.25)',
  },
  layout: {
    sidebarWidth: 256,
    headerHeight: 64,
    pagePadding: 24,
  },
} as const

export type AdminUiTokens = typeof adminUiTokens
