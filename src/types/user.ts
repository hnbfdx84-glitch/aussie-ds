export interface UploadUserFile {
  name: string
  url?: string
  response?: { data?: string | { url?: string } }
}

/** 分销商入驻区域（由注册国家/地区推导）：中国 / 海外 */
export type MerchantRegion = 'CN' | 'OVERSEAS'

/** 税号/执照类型：营业执照 / 澳洲 ABN / 澳洲 ACN */
export type TaxIdType = 'ABN' | 'ACN' | 'CN_LICENSE'

/** 法人/实控人证件类型：身份证 / 护照 / 驾驶证 */
export type idDocType = 'cn_id_card' | 'passport' | 'au_driver_license'

export interface RegisterUserItem {
  /** 商户信息主键 ds_merchant_info.id */
  id?: number
  merchantInfoId?: number
  userId?: number
  email?: string
  password?: string
  mobile?: string
  username?: string
  buyerId?: string
  interRemark?: string
  remark?: string
  /** 驳回原因（对用户可见，优先于 remark） */
  auditRejectRemark?: string
  auditStatus?: number
  infoAuditStatus?: number
  auditStatusName?: string
  /** 入驻区域：由注册国家/地区推导（CN / OVERSEAS） */
  merchantRegion?: MerchantRegion
  /** 分销商公司全称 */
  companyName?: string
  legalPerson?: string
  /** 证件号码 */
  legalIdNumber?: string
  /** 税号类型：营业执照 / ABN / ACN */
  taxIdType?: TaxIdType
  /** 澳洲税号（ABN/ACN）或营业执照号 */
  abnCode?: string
  gstCode?: string
  companyAddr?: string
  /** 分销店铺链接 */
  companyWebsite?: string
  city?: string
  province?: string
  postcode?: string
  /** 注册国家/地区，用于中国/海外业务分流 */
  country?: string
  acceptMarketing?: number
  acceptTerms?: number
  businessLicenseUrl?: string
  idCardFrontUrl?: string
  idCardBackUrl?: string
  /** 身份证件类型：身份证 / 护照 / 驾驶证 */
  idDocType?: idDocType
  /** 地址证明（水电煤账单或银行地址证明） */
  addressProofUrl?: string
  /** 法人/实控人生物验证材料（人脸/活体） */
  biometricUrl?: string
  /** 银行账户名（须与公司全称或法人名一致） */
  bankAccountName?: string
  bankName?: string
  /** 中国：开户支行 */
  bankBranch?: string
  /** 海外：澳洲 BSB */
  bankBsb?: string
  /** 海外：SWIFT / BIC（非澳地区可选） */
  bankSwift?: string
  bankAccountNumber?: string
  onboardingToken?: string
  /** 入驻费（澳元） */
  joinFee?: number
  /** 入驻资料提交时间（接口字段名可能不同，页面会做兼容读取） */
  submittedAt?: string
  submitTime?: string
  createTime?: string | number
  createdAt?: string
  gmtCreate?: string
  /** 用户注册时间 */
  regTime?: number | string
  /** 审核时间 */
  auditTime?: number | string
}
