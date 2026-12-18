<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { ratePasswordStrength, type PasswordCheckInput } from '@/utils/passwordPolicy'

const props = defineProps<{
  password: string
  username?: string
  email?: string
  mobile?: string
  previousPasswords?: string[]
  tone?: 'light' | 'dark'
}>()

const { t } = useI18n()

const strength = computed(() => {
  const input: PasswordCheckInput = {
    username: props.username,
    email: props.email,
    mobile: props.mobile,
    previousPasswords: props.previousPasswords,
  }
  return ratePasswordStrength(props.password, input)
})

const level = computed(() => {
  if (strength.value === 'excellent') return 3
  if (strength.value === 'strong') return 2
  if (strength.value === 'weak') return 1
  return 0
})

const strengthText = computed(() => {
  if (strength.value === 'weak') return t('passwordPolicy.strengthWeak')
  if (strength.value === 'strong') return t('passwordPolicy.strengthStrong')
  if (strength.value === 'excellent') return t('passwordPolicy.strengthExcellent')
  return ''
})
</script>

<template>
  <div
    v-if="strength"
    class="password-strength"
    :class="[`password-strength--${strength}`, { 'password-strength--dark': tone === 'dark' }]"
  >
    <div class="password-strength__row">
      <span class="password-strength__label">{{ t('passwordPolicy.strengthLabel') }}</span>
      <span class="password-strength__bars" aria-hidden="true">
        <i :class="{ 'is-on': level >= 1 }" />
        <i :class="{ 'is-on': level >= 2 }" />
        <i :class="{ 'is-on': level >= 3 }" />
      </span>
      <span class="password-strength__level">{{ strengthText }}</span>
    </div>
    <p v-if="strength === 'weak'" class="password-strength__compose">{{ t('passwordPolicy.compose') }}</p>
  </div>
</template>

<style scoped lang="scss">
.password-strength {
  margin-top: 8px;

  &__row {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    line-height: 1.4;
  }

  &__label {
    color: #64748b;
  }

  &__bars {
    display: inline-flex;
    gap: 3px;

    i {
      width: 18px;
      height: 4px;
      border-radius: 999px;
      background: #e2e8f0;
    }
  }

  &__level {
    font-weight: 600;
  }

  &__compose {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: #64748b;
  }

  &--weak {
    .password-strength__level {
      color: #ef4444;
    }

    .is-on {
      background: #ef4444;
    }
  }

  &--strong {
    .password-strength__level {
      color: #d97706;
    }

    .is-on {
      background: #f59e0b;
    }
  }

  &--excellent {
    .password-strength__level {
      color: #16a34a;
    }

    .is-on {
      background: #22c55e;
    }
  }

  &--dark {
    .password-strength__label,
    .password-strength__compose {
      color: #94a3b8;
    }

    .password-strength__bars i {
      background: #334155;
    }
  }
}
</style>
