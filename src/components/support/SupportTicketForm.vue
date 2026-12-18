<script setup lang="ts">
import { Message, User } from '@element-plus/icons-vue'
import { useSupportTicketForm } from '@/composables/useSupportTicketForm'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
const { t } = useI18n()
const props = withDefaults(
  defineProps<{
    compact?: boolean
    showActions?: boolean
    submitText?: string
  }>(),
  {
    compact: false,
    showActions: false,
  },
)
const resolvedSubmitText = computed(() => props.submitText ?? t('support.submit'))




const emit = defineEmits<{
  submitted: []
}>()

const { formRef, form, rules, submitting, submit, reset } = useSupportTicketForm()

async function onSubmit() {
  const ok = await submit()
  if (ok) emit('submitted')
}

defineExpose({ submit: onSubmit, reset, submitting })
</script>

<template>
  <el-form
      ref="formRef"
      class="support-form"
      :class="{ 'support-form--compact': compact }"
      :model="form"
      :rules="rules"
      label-position="top"
      @submit.prevent="onSubmit"
  >
    <el-form-item :label="t('support.name')" prop="name">
      <el-input v-model="form.name" :placeholder="t('support.namePlaceholder')">
        <template #prefix>
          <el-icon><User /></el-icon>
        </template>
      </el-input>
    </el-form-item>
    <el-form-item :label="t('support.email')" prop="email">
      <el-input v-model="form.email" type="text" placeholder="name@company.com">
        <template #prefix>
          <el-icon><Message /></el-icon>
        </template>
      </el-input>
    </el-form-item>
    <el-form-item :label="t('support.issueDesc')" prop="description">
      <el-input
          v-model="form.description"
          type="textarea"
          :rows="compact ? 3 : 4"
          resize="none"
          :placeholder="t('support.issuePlaceholder')"
      />
    </el-form-item>

    <div v-if="showActions" class="support-form__actions">
      <el-button type="primary" class="support-form__submit" :loading="submitting" native-type="submit">
        {{ resolvedSubmitText }}
      </el-button>
    </div>
  </el-form>
</template>

<style scoped lang="scss">
.support-form {
  :deep(.el-form-item__label) {
    font-size: var(--font-size-xs);
    font-weight: 600;
    color: var(--text-primary);
    margin-bottom: 6px;
  }

  :deep(.el-input__wrapper),
  :deep(.el-textarea__inner) {
    border-radius: 8px;
  }

  :deep(.el-input__prefix) {
    color: #8b90a0;
  }

  &--compact {
    :deep(.el-form-item) {
      margin-bottom: 18px;
    }

    :deep(.el-form-item__label) {
      line-height: 1.2;
    }
  }

  &__actions {
    margin-top: 4px;
  }

  &__submit {
    width: 100%;
    height: 40px;
    border-radius: 10px;
    font-weight: 600;
    letter-spacing: 0.02em;
  }

  &--compact &__submit {
    border: 0;
    background: linear-gradient(135deg, var(--primary-blue), var(--gradient-mid));
  }
}
</style>
