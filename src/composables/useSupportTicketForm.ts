import {computed, reactive, ref} from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { ElMessage } from 'element-plus'
import { submitSupportTicket } from '@/api/support'
import { useI18n } from 'vue-i18n'

import {useUserStore} from '@/stores/user'

const userStore = useUserStore()

export function useSupportTicketForm() {
  const { t } = useI18n()
  const formRef = ref<FormInstance>()
  const submitting = ref(false)
  const form = reactive({
    name: userStore.user?.nickname || userStore.user?.username,
    email: userStore.user?.email,
    description: '',
  })



  const rules = computed<FormRules>(() => ({
    name: [{ required: true, message: t('support.nameRequired'), trigger: 'blur' }],
    email: [
      { required: true, message: t('support.emailRequired'), trigger: 'blur' },
      { type: 'email', message: t('support.emailInvalid'), trigger: 'blur' },
    ],
    description: [{ required: true, message: t('support.messageRequired'), trigger: 'blur' }],
  }))

  function reset() {
    formRef.value?.resetFields()
  }

  async function submit(): Promise<boolean> {
    if (!formRef.value) return false
    try {
      const valid = await formRef.value.validate()
      if (!valid) return false
    } catch {
      return false
    }
    submitting.value = true
    try {
      await submitSupportTicket({ ...form })
      ElMessage.success(t('support.submitSuccess'))
      reset()
      return true
    } catch {
      return false
    } finally {
      submitting.value = false
    }
  }

  return { formRef, form, rules, submitting, submit, reset }
}
