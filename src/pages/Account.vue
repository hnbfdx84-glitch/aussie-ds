<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, type FormInstance, type FormRules } from 'element-plus'
import { useI18n } from 'vue-i18n'
import { useUserStore } from '@/stores/user'
import { changePassword, fetchMyMerchantInfo } from '@/api/auth'
import { isApiSuccess } from '@/utils/apiResult'
import { checkPasswordPolicy, PASSWORD_MAX_LENGTH, rememberPassword, type PasswordIssue } from '@/utils/passwordPolicy'
import PasswordStrengthMeter from '@/components/PasswordStrengthMeter.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import DocUploadBox from '@/components/register/DocUploadBox.vue'
import { MERCHANT_AUDIT_STATUS, qualificationAuditI18nKey } from '@/constants/onboarding'
import type { RegisterUserItem } from '@/types/user.ts'

const { t } = useI18n()
const userStore = useUserStore()

const activeTab = ref('qualification')
const loading = ref(false)
const savingPassword = ref(false)
const merchant = ref<RegisterUserItem | null>(null)
const passwordFormRef = ref<FormInstance>()
const passwordForm = reactive({
  current: '',
  next: '',
  confirm: '',
})

function passwordIssueText(issue: PasswordIssue) {
  if (issue === 'required') return t('passwordPolicy.required')
  return `${t(`passwordPolicy.${issue}`)} ${t('passwordPolicy.compose')}`
}

const passwordRules = computed<FormRules>(() => ({
  current: [
    { required: true, message: t('account.fillCurrentPassword'), trigger: 'blur' },
  ],
  next: [
    { required: true, message: t('account.fillNewPassword'), trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (!value) {
          callback()
          return
        }
        const issue = checkPasswordPolicy(value, {
          username: merchant.value?.username || userStore.user?.username,
          email: merchant.value?.email || userStore.user?.email,
          mobile: merchant.value?.mobile,
          previousPasswords: passwordForm.current ? [passwordForm.current] : [],
        })
        if (issue) {
          callback(new Error(passwordIssueText(issue)))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
  confirm: [
    { required: true, message: t('account.fillConfirmPassword'), trigger: 'blur' },
    {
      validator: (_rule, value: string, callback) => {
        if (value !== passwordForm.next) {
          callback(new Error(t('account.passwordMismatch')))
          return
        }
        callback()
      },
      trigger: 'blur',
    },
  ],
}))
const previewVisible = ref(false)
const previewFiles = ref<Array<{ fileUrl: string; fileName?: string }>>([])

function text(value?: string | number | null) {
  const next = value == null ? '' : String(value).trim()
  return next || t('account.emptyValue')
}

function countryText(code?: string) {
  if (code === 'CN') return t('register.countryCN')
  if (code === 'AU') return t('register.countryAU')
  if (code === 'NZ') return t('register.countryNZ')
  if (code === 'OTHER') return t('register.countryOther')
  return text(code)
}

function idDocTypeText(code?: string) {
  if (code === 'cn_id_card') return t('register.idDocTypeCN')
  if (code === 'passport') return t('register.idDocTypePassport')
  if (code === 'au_driver_license') return t('register.idDocTypeLicense')
  return text(code)
}

function taxIdTypeText(code?: string) {
  if (code === 'CN_LICENSE') return t('register.taxIdTypeLicense')
  if (code === 'ABN') return t('register.taxIdTypeABN')
  if (code === 'ACN') return t('register.taxIdTypeACN')
  return text(code)
}

function taxIdLabel(code?: string) {
  if (code === 'ACN') return t('register.taxIdLabelACN')
  if (code === 'CN_LICENSE') return t('register.taxIdLabelLicense')
  return t('register.taxIdLabelABN')
}

function idFrontLabel(code?: string) {
  if (code === 'cn_id_card') return t('register.idFrontLabelCN')
  if (code === 'au_driver_license') return t('register.idFrontLabelLicense')
  return t('register.idFrontLabelPassport')
}

const info = computed(() => merchant.value)
const isChina = computed(() => info.value?.country === 'CN')
const needIdCardBack = computed(() => info.value?.idDocType === 'cn_id_card')
const auditStatus = computed(
  () => info.value?.auditStatus ?? userStore.user?.auditStatus ?? null,
)
const auditStatusText = computed(() => {
  const key = qualificationAuditI18nKey(auditStatus.value)
  return key ? t(key) : t('account.emptyValue')
})
const auditStatusTagType = computed(() => {
  switch (auditStatus.value) {
    case MERCHANT_AUDIT_STATUS.APPROVED:
      return 'success'
    case MERCHANT_AUDIT_STATUS.APPROVED_UNPAID:
      return 'warning'
    case MERCHANT_AUDIT_STATUS.REJECTED:
      return 'danger'
    default:
      return 'info'
  }
})

function openPreview(url: string) {
  if (!url) return
  previewFiles.value = [{ fileUrl: url }]
  previewVisible.value = true
}

async function loadMerchant() {
  loading.value = true
  try {
    const res = await fetchMyMerchantInfo()
    merchant.value = isApiSuccess(res.code) ? res.data ?? null : null
  } catch {
    merchant.value = null
    ElMessage.error(t('account.qualificationLoadFailed'))
  } finally {
    loading.value = false
  }
}

async function submitPassword() {
  const form = passwordFormRef.value
  if (!form) return
  try {
    await form.validate()
  } catch {
    return
  }
  savingPassword.value = true
  try {
    await changePassword({
      currentPassword: passwordForm.current,
      newPassword: passwordForm.next,
    })
    rememberPassword(passwordForm.current, {
      username: merchant.value?.username || userStore.user?.username,
      email: merchant.value?.email || userStore.user?.email,
    })
    rememberPassword(passwordForm.next, {
      username: merchant.value?.username || userStore.user?.username,
      email: merchant.value?.email || userStore.user?.email,
      mobile: merchant.value?.mobile,
    })
    ElMessage.success(t('account.passwordUpdated'))
    passwordForm.current = ''
    passwordForm.next = ''
    passwordForm.confirm = ''
    form.clearValidate()
  } finally {
    savingPassword.value = false
  }
}

onMounted(() => {
  void loadMerchant()
})
</script>

<template>
  <div class="account-settings">
    <el-tabs v-model="activeTab" class="account-settings__tabs">
      <el-tab-pane :label="t('account.qualification')" name="qualification" />
      <el-tab-pane :label="t('account.changePassword')" name="security" />
    </el-tabs>

    <div v-show="activeTab === 'qualification'" v-loading="loading" class="account-settings__pane">
    <div class="panel-card">
      <div class="panel-card__head">
        <h3>{{ t('account.basicInfo') }}</h3>
      </div>
      <el-form label-position="right" label-width="168px" class="account-settings__form">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item :label="t('account.email')">
              <el-input :model-value="text(info?.email || userStore.user?.email)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('account.accountStatus')">
              <div class="account-settings__status">
                <el-tag v-if="auditStatus != null" :type="auditStatusTagType" effect="light">
                  {{ auditStatusText }}
                </el-tag>
                <span v-else>{{ t('account.emptyValue') }}</span>
              </div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('account.username')">
              <el-input :model-value="text(info?.username || userStore.user?.username)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.phoneLabel')">
              <el-input :model-value="text(info?.mobile)" disabled />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <div class="panel-card">
      <div class="panel-card__head">
        <h3>{{ t('register.sectionBusiness') }}</h3>
      </div>
      <p class="account-settings__hint">{{ t('account.qualificationHint') }}</p>
      <div v-if="!loading && !info" class="account-settings__empty">{{ t('account.qualificationEmpty') }}</div>
      <el-form v-else label-position="right" label-width="168px" class="account-settings__form">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item :label="t('register.countryLabel')">
              <el-input :model-value="countryText(info?.country)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.companyNameLabel')">
              <el-input :model-value="text(info?.companyName)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.legalPersonLabel')">
              <el-input :model-value="text(info?.legalPerson)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.idDocTypeLabel')">
              <el-input :model-value="idDocTypeText(info?.idDocType)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.legalIdNumberLabel')">
              <el-input :model-value="text(info?.legalIdNumber)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.taxIdTypeLabel')">
              <el-input :model-value="taxIdTypeText(info?.taxIdType)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="taxIdLabel(info?.taxIdType)">
              <el-input :model-value="text(info?.abnCode)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item :label="t('register.companyAddrLabel')">
              <el-input :model-value="text(info?.companyAddr)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="24">
            <el-form-item :label="t('register.companyWebsite')">
              <el-input :model-value="text(info?.companyWebsite)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item :label="isChina ? t('register.provinceLabelCN') : t('register.provinceLabelOther')">
              <el-input :model-value="text(info?.province)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item :label="t('register.cityLabel')">
              <el-input :model-value="text(info?.city)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item :label="t('register.postcodeLabel')">
              <el-input :model-value="text(info?.postcode)" disabled />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <div class="panel-card">
      <div class="panel-card__head">
        <h3>{{ t('register.sectionBank') }}</h3>
      </div>
      <el-form label-position="right" label-width="168px" class="account-settings__form">
        <el-row :gutter="20">
          <el-col :span="12">
            <el-form-item :label="t('register.bankAccountNameLabel')">
              <el-input :model-value="text(info?.bankAccountName)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.bankNameLabel')">
              <el-input :model-value="text(info?.bankName)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.bankAccountNumberLabel')">
              <el-input :model-value="text(info?.bankAccountNumber)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="BSB">
              <el-input :model-value="text(info?.bankBsb)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item :label="t('register.bankBranchLabel')">
              <el-input :model-value="text(info?.bankBranch)" disabled />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="SWIFT / BIC">
              <el-input :model-value="text(info?.bankSwift)" disabled />
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <div class="panel-card">
      <div class="panel-card__head">
        <h3>{{ t('account.documents') }}</h3>
      </div>
      <div class="account-settings__docs">
        <DocUploadBox
          disabled
          :model-value="info?.idCardFrontUrl || ''"
          :label="idFrontLabel(info?.idDocType)"
          @preview="openPreview"
        />
        <DocUploadBox
          v-if="needIdCardBack"
          disabled
          :model-value="info?.idCardBackUrl || ''"
          :label="t('register.idBackLabel')"
          @preview="openPreview"
        />
        <DocUploadBox
          disabled
          :model-value="info?.businessLicenseUrl || ''"
          :label="t('register.businessLicenseTitle')"
          @preview="openPreview"
        />
        <DocUploadBox
          disabled
          :model-value="info?.addressProofUrl || ''"
          :label="t('register.addressProofTitle')"
          @preview="openPreview"
        />
      </div>
    </div>
    </div>

    <div v-show="activeTab === 'security'" class="account-settings__pane">
      <div class="panel-card panel-card--password">
        <div class="panel-card__head">
          <div>
            <h3>{{ t('account.changePassword') }}</h3>
            <p class="account-settings__lead">{{ t('passwordPolicy.hint') }}</p>
          </div>
        </div>
        <el-form
          ref="passwordFormRef"
          :model="passwordForm"
          :rules="passwordRules"
          label-position="top"
          class="account-settings__password"
          @submit.prevent="submitPassword"
        >
          <el-form-item :label="t('account.currentPassword')" prop="current">
            <el-input
              v-model="passwordForm.current"
              type="password"
              show-password
              autocomplete="current-password"
            />
          </el-form-item>
          <el-form-item :label="t('account.newPassword')" prop="next">
            <el-input
              v-model="passwordForm.next"
              type="password"
              show-password
              :maxlength="PASSWORD_MAX_LENGTH"
              autocomplete="new-password"
            />
            <PasswordStrengthMeter
              :password="passwordForm.next"
              :username="merchant?.username || userStore.user?.username"
              :email="merchant?.email || userStore.user?.email"
              :mobile="merchant?.mobile"
              :previous-passwords="passwordForm.current ? [passwordForm.current] : []"
            />
          </el-form-item>
          <el-form-item :label="t('account.confirmNewPassword')" prop="confirm">
            <el-input
              v-model="passwordForm.confirm"
              type="password"
              show-password
              :maxlength="PASSWORD_MAX_LENGTH"
              autocomplete="new-password"
            />
          </el-form-item>
          <el-form-item class="account-settings__password-actions">
            <el-button type="primary" native-type="submit" :loading="savingPassword">
              {{ t('account.updatePassword') }}
            </el-button>
          </el-form-item>
        </el-form>
      </div>
    </div>

    <FileViewer
      v-model="previewVisible"
      :file-array="previewFiles"
      @close="previewVisible = false"
    />
  </div>
</template>

<style scoped lang="scss">
.account-settings {
  display: flex;
  flex-direction: column;
  gap: 16px;

  &__tabs {
    :deep(.el-tabs__header) {
      margin: 0 0 4px;
    }

    :deep(.el-tabs__item) {
      font-size: 15px;
      font-weight: 550;
    }

    :deep(.el-tabs__content) {
      display: none;
    }
  }

  &__pane {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }
}

.panel-card {
  background: #fff;
  border: 1px solid #e5e7eb;
  border-radius: 12px;
  padding: 20px 20px 8px;
  box-shadow: 0 2px 10px rgba(15, 23, 42, 0.06);

  &__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;

    h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
    }
  }

  &--password {
    max-width: 480px;
    padding: 24px 24px 8px;
  }
}

.account-settings__lead {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: #667085;
}

.account-settings__hint {
  margin: -4px 0 16px 168px;
  font-size: 13px;
  color: #667085;
}

.account-settings__password {
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }

  &-actions {
    margin-top: 4px;
    padding-bottom: 12px;

    :deep(.el-form-item__content) {
      margin-left: 0 !important;
    }

    .el-button {
      min-width: 120px;
    }
  }
}

.account-settings__empty {
  padding: 8px 0 16px 168px;
  color: #667085;
  font-size: 14px;
}

.account-settings__status {
  display: flex;
  align-items: center;
  min-height: 32px;
}

.account-settings__form {
  :deep(.el-input.is-disabled .el-input__wrapper) {
    background: #f8fafc;
    box-shadow: 0 0 0 1px #eef1f6 inset;
  }

  :deep(.el-input.is-disabled .el-input__inner) {
    color: #0f172a;
    -webkit-text-fill-color: #0f172a;
  }
}

.account-settings__docs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  padding-bottom: 12px;
}

@media (max-width: 900px) {
  .account-settings__hint,
  .account-settings__empty {
    margin-left: 0;
    padding-left: 0;
  }

  .account-settings__docs {
    grid-template-columns: 1fr;
  }

  .account-settings__form {
    :deep(.el-col) {
      max-width: 100%;
      flex: 0 0 100%;
    }

    :deep(.el-form-item) {
      display: flex;
      flex-direction: column;
      align-items: stretch;
    }

    :deep(.el-form-item__label) {
      width: auto !important;
      height: auto;
      justify-content: flex-start;
      text-align: left;
      line-height: 1.4;
      padding: 0 0 6px;
    }

    :deep(.el-form-item__content) {
      margin-left: 0 !important;
    }
  }
}
</style>
