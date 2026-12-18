<template>
  <AdminPageShell>
    <!-- 筛选区域 -->
    <AdminFilterCard title="筛选查询">
      <el-form :model="filters" class="filter-form adaptive" @submit.prevent="onSearch">
        <el-form-item label="售后类型">
          <el-select v-model="activeType" placeholder="请选择售后类型" class="form-control" @change="onSearch">
            <el-option label="全部" value="all"/>
            <el-option
                v-for="opt in afterSaleTypeOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="审批状态">
          <el-select v-model="activeApprovalStatus" placeholder="请选择审批状态" class="form-control" @change="onSearch">
            <el-option
                v-for="opt in approvalStatusOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="回复状态">
          <el-select v-model="activeReplyStatus" placeholder="请选择回复状态" class="form-control" @change="onSearch">
            <el-option
                v-for="opt in replyStatusOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
            />
          </el-select>
        </el-form-item>

        <el-form-item label="售后单号" prop="afterSaleNo">
          <el-input v-model="filters.afterSaleNo" placeholder="输入售后单号" class="form-control" @keydown.enter="onSearch"
                    clearable/>
        </el-form-item>

        <el-form-item label="订单编号" prop="orderNo">
          <el-input v-model="filters.orderNo" placeholder="输入订单编号" class="form-control" @keydown.enter="onSearch"
                    clearable/>
        </el-form-item>

        <el-form-item label="邮箱" prop="email">
          <el-input v-model="filters.email" placeholder="输入联系邮箱" class="form-control" @keydown.enter="onSearch" clearable/>
        </el-form-item>

        <el-form-item class="form-actions adaptive">
          <el-button type="primary" native-type="submit" :icon="Search">搜索</el-button>
          <el-button @click="onReset" :icon="Refresh">重置</el-button>
          <el-button
              @click="exportAfterSales"
              :disabled="selectedRows.length === 0"
              :icon="Download"
          >
            导出
          </el-button>
        </el-form-item>
      </el-form>
    </AdminFilterCard>

    <!-- 数据表格 -->
    <AdminTableCard
        :total="pager.total.value"
        :current-page="pager.pageNum.value"
        :page-size="pager.pageSize.value"
        @page-change="pager.onPageChange"
        @page-size-change="pager.onSizeChange"
    >
      <el-table
          :data="pager.records.value"
          style="width: 100%"
          @selection-change="onSelectionChange"
          stripe
          border
          max-height="520" v-loading="pager.loading.value"
      >
        <!-- 固定勾选列 -->
        <el-table-column type="selection" width="55" align="center" fixed="left"/>

        <el-table-column prop="afterSaleNo" label="售后单号" min-width="160" sortable fixed="left" align="center"
                         show-overflow-tooltip>
          <template #default="{ row }">
            <el-link type="primary" @click="showDetail(row)">{{ row.afterSaleNo }}</el-link>
          </template>
        </el-table-column>

        <el-table-column prop="orderNo" label="订单编号" min-width="180" align="center">
          <template #default="{ row }">
            <span :class="{ 'order-no-duplicate': row.duplicateOrderNo }">{{ row.orderNo }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="sku" label="SKU" min-width="180" align="center" show-overflow-tooltip/>

        <el-table-column prop="type" label="售后类型" width="110" align="center">
          <template #default="{ row }">
            <el-tag
                :type="getAfterSaleTypeTagType(row.afterSaleTypeCode)"
                size="small"
                v-if="row.afterSaleTypeCode"
            >
              {{ row.type }}
            </el-tag>
            <span v-else class="empty-value">—</span>
          </template>
        </el-table-column>

        <!-- 审批状态列 -->
        <el-table-column prop="amount" label="申请金额" width="100" align="center">
          <template #default="{ row }">
            <span class="amount-text">
              {{ formatOrderPrice(row.amount, row.currency) }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="applicant" label="申请人" width="100" align="center"/>
        <el-table-column label="审批状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag
                :type="getApprovalStatusType(row.approvalStatus, row.needsApproval)"
                size="small"
            >
              {{ getApprovalStatusText(row.approvalStatus, row.needsApproval) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="售后状态" width="100" align="center">
          <template #default="{ row }">
            <AdminStatusTag :text="row.status"/>
          </template>
        </el-table-column>

        <!-- 回复状态：按售后时间线里的分销商编辑时间与客服处理时间（同意/拒绝）推导 -->
        <el-table-column label="回复状态" width="110" align="center">
          <template #default="{ row }">
            <el-tag :type="row.replyStatus === 'REPLIED' ? 'success' : 'warning'" size="small">
              {{ getReplyStatusText(row.replyStatus) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="createdAt" label="申请时间" width="160" sortable align="center"/>

        <!-- 操作列 -->
        <el-table-column label="操作" width="220" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton variant="info" @click="showDetail(row)">详情</AdminActionButton>
              <AdminActionButton
                  v-if="row.afterSaleStatus !== 'PROCESSED' && can('aus_drop_after_sales:edit')"
                  @click="openEditDialog(row)"
              >{{ row.approvalStatus === 'approved' ? '补录物流' : '编辑' }}
              </AdminActionButton>
              <AdminActionButton
                  v-if="canApprove(row) && can('aus_drop_after_sales:approve')"
                  variant="success"
                  @click="openApprovalDialog(row)"
              >
                {{ row.approvalStatus === 'rejected' ? '再次审批' : '审批' }}
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 详情弹窗：固定高度，内容区滚动，按钮常驻底部 -->
    <el-dialog
        v-model="detailVisible"
        title="售后详情"
        width="70%"
        top="5vh"
        destroy-on-close
        class="after-sale-detail-dialog"
    >
      <div v-if="currentDetail" class="detail-container">
        <div class="detail-main">
          <el-descriptions :column="2" border class="detail-descriptions">
            <el-descriptions-item label="售后单号" label-class-name="detail-label">
              {{ currentDetail.afterSaleNo }}
            </el-descriptions-item>
            <el-descriptions-item label="订单编号" label-class-name="detail-label">
              {{ currentDetail.orderNo }}
            </el-descriptions-item>
            <el-descriptions-item label="商品标题" :span="2" label-class-name="detail-label">
              {{ currentDetail.title }}
            </el-descriptions-item>
            <el-descriptions-item label="售后类型" label-class-name="detail-label">
              <el-tag v-if="currentDetail.afterSaleTypeCode" :type="getAfterSaleTypeTagType(currentDetail.afterSaleTypeCode)">
                {{ currentDetail.type }}
              </el-tag>
              <span v-else class="empty-value">—</span>
            </el-descriptions-item>
            <el-descriptions-item label="审批状态" label-class-name="detail-label">
              <el-tag
                  :type="getApprovalStatusType(currentDetail.approvalStatus, currentDetail.needsApproval)"
                  size="small"
              >
                {{ getApprovalStatusText(currentDetail.approvalStatus, currentDetail.needsApproval) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="售后状态" label-class-name="detail-label">
              <AdminStatusTag :text="currentDetail.status"/>
            </el-descriptions-item>
            <el-descriptions-item label="申请金额" label-class-name="detail-label">
              {{ formatOrderPrice(currentDetail.amount, currentDetail.currency) }}
            </el-descriptions-item>
            <el-descriptions-item label="申请人" label-class-name="detail-label">
              {{ currentDetail.applicant }}
            </el-descriptions-item>
            <el-descriptions-item label="联系邮箱" label-class-name="detail-label">
              {{ currentDetail.email }}
            </el-descriptions-item>
            <el-descriptions-item label="申请时间" label-class-name="detail-label">
              {{ currentDetail.createdAt }}
            </el-descriptions-item>
            <el-descriptions-item label="回复状态" label-class-name="detail-label">
              <el-tag :type="currentDetail.replyStatus === 'REPLIED' ? 'success' : 'warning'" size="small">
                {{ getReplyStatusText(currentDetail.replyStatus) }}
              </el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="售后原因" label-class-name="detail-label">
              {{ currentDetail.reasonText }}
            </el-descriptions-item>
            <el-descriptions-item label="详情" label-class-name="detail-label">
              {{ currentDetail.applyRemark }}
            </el-descriptions-item>

            <!-- 重发类 / 退货类物流信息：始终展示（未填写时显示 —） -->
            <el-descriptions-item
                v-if="isResendAfterSaleType(currentDetail.afterSaleTypeCode) || isReturnAfterSaleType(currentDetail.afterSaleTypeCode) || currentDetail.trackingNumber || currentDetail.carrierCode"
                label="Tracking Num"
                label-class-name="detail-label"
            >
              {{ currentDetail.trackingNumber || '—' }}
            </el-descriptions-item>
            <el-descriptions-item
                v-if="isResendAfterSaleType(currentDetail.afterSaleTypeCode) || isReturnAfterSaleType(currentDetail.afterSaleTypeCode) || currentDetail.trackingNumber || currentDetail.carrierCode"
                label="物流商"
                label-class-name="detail-label"
            >
              {{ currentDetail.carrierName || currentDetail.carrierCode || '—' }}
            </el-descriptions-item>

            <!-- 审批信息 -->
            <el-descriptions-item
                label="审批信息"
                :span="2"
                label-class-name="detail-label"
                v-if="currentDetail.approvalStatus !== 'pending'"
            >
              <div class="approval-info">
                <p><strong>审批人：</strong>{{ currentDetail.approver }}</p>
                <p><strong>审批时间：</strong>{{ currentDetail.approvedAt }}</p>
                <p><strong>审批意见：</strong>{{ currentDetail.approvalComment }}</p>
              </div>
            </el-descriptions-item>

            <!-- 售后凭证 - 新增部分 -->
            <el-descriptions-item
                label="售后凭证"
                :span="2"
                label-class-name="detail-label"
                v-if="currentDetail.vouchers && currentDetail.vouchers.length > 0"
            >
              <div class="voucher-section">
                <div class="voucher-list">
                  <div
                      v-for="(voucher, index) in currentDetail.vouchers"
                      :key="index"
                      class="voucher-item"
                      @click="openPreview(currentDetail.vouchers, Number(index))"
                  >
                    <div class="voucher-preview">
                      <template v-if="voucher.type === 'image'">
                        <el-image
                            :src="voucher.url"
                            fit="cover"
                            class="voucher-image"
                        />
                        <div class="voucher-type">
                          <el-icon>
                            <Picture/>
                          </el-icon>
                        </div>
                      </template>
                      <template v-else-if="voucher.type === 'video'">
                        <div class="video-placeholder">
                          <el-icon class="video-icon">
                            <VideoCamera/>
                          </el-icon>
                          <span class="video-text">视频</span>
                        </div>
                        <div class="voucher-type video">
                          <el-icon>
                            <VideoCamera/>
                          </el-icon>
                        </div>
                      </template>
                    </div>
                    <div class="voucher-name">{{ voucher.name }}</div>
                  </div>
                </div>
                <div class="voucher-tip">
                  <el-icon>
                    <InfoFilled/>
                  </el-icon>
                  <span>点击凭证可预览大图或播放视频</span>
                </div>
              </div>
            </el-descriptions-item>
          </el-descriptions>

          <!-- 售后时间线：同一售后单号，按创建时间倒序 -->
          <div class="detail-timeline">
            <div class="detail-timeline__title">
              <el-icon>
                <Clock/>
              </el-icon>
              <span>售后时间线</span>
            </div>
            <el-timeline>
              <el-timeline-item
                  v-for="node in detailTimeline"
                  :key="node.key"
                  :timestamp="node.timestamp"
                  placement="top"
                  type="primary"
              >
                <div class="timeline-card">
                  <div class="timeline-card__head">
                    <span class="timeline-card__action">{{ node.actionLabel }}</span>
                    <span v-if="node.operator" class="timeline-card__operator">{{ node.operator }}</span>
                  </div>
                  <div v-for="row in node.rows" :key="row.key" class="timeline-card__row">
                    <span class="timeline-card__label">{{ row.label }}</span>
                    <span class="timeline-card__value" :class="{ 'timeline-card__value--amount': row.amount }">
                    {{ row.value }}
                  </span>
                  </div>
                  <div class="timeline-card__row" v-if="node.vouchers.length">
                    <span class="timeline-card__label">售后凭证</span>
                    <div class="timeline-vouchers">
                      <div
                          v-for="(voucher, index) in node.vouchers"
                          :key="`${node.key}-voucher-${index}`"
                          class="voucher-item"
                          @click="openPreview(node.vouchers, Number(index))"
                      >
                        <div class="voucher-preview">
                          <template v-if="voucher.type === 'image'">
                            <el-image :src="voucher.url" fit="cover" class="voucher-image"/>
                            <div class="voucher-type">
                              <el-icon>
                                <Picture/>
                              </el-icon>
                            </div>
                          </template>
                          <template v-else>
                            <div class="video-placeholder">
                              <el-icon class="video-icon">
                                <VideoCamera/>
                              </el-icon>
                              <span class="video-text">视频</span>
                            </div>
                            <div class="voucher-type video">
                              <el-icon>
                                <VideoCamera/>
                              </el-icon>
                            </div>
                          </template>
                        </div>
                        <div class="voucher-name">{{ voucher.name }}</div>
                      </div>
                    </div>
                  </div>
                </div>
              </el-timeline-item>
            </el-timeline>
          </div>
        </div>

        <!-- 客服备注：与左侧等高，可编辑；只展示最新一条，保存后追加到 ds_after_sale_remark -->
        <aside class="detail-customer-remark">
          <div class="detail-customer-remark__title">
            <el-icon>
              <ChatLineSquare/>
            </el-icon>
            <span>客服备注</span>
          </div>
          <template v-if="isEditingCustomerRemark">
            <el-input
                v-model="customerRemarkDraft"
                type="textarea"
                :rows="6"
                maxlength="2000"
                show-word-limit
                placeholder="请输入客服备注"
                class="detail-customer-remark__edit"
                @blur="saveCustomerRemark"
            />
            <div class="detail-customer-remark__tip">点击外部自动保存</div>
          </template>
          <div
              v-else
              class="detail-customer-remark__content"
              :class="{ 'is-empty': !latestCustomerRemark }"
              @click="startEditCustomerRemark"
          >
            {{ latestCustomerRemark || '点击添加客服备注' }}
          </div>
        </aside>
      </div>
      <template #footer>
        <div v-if="currentDetail" class="detail-actions">
          <el-button @click="detailVisible = false">关闭</el-button>
          <el-button
              type="success"
              @click="openCustomerRemarkDialog('AGREE')"
              :icon="CircleCheck"
              v-if="currentDetail.afterSaleStatus !== 'PROCESSED' && can('aus_drop_after_sales:customer:agree')"
          >
            同意
          </el-button>
          <el-button
              type="danger"
              @click="openCustomerRemarkDialog('REJECT')"
              :icon="CircleClose"
              v-if="currentDetail.afterSaleStatus !== 'PROCESSED' && can('aus_drop_after_sales:customer:reject')"
          >
            拒绝
          </el-button>
          <el-button
              type="success"
              @click="openApprovalDialog(currentDetail)"
              :icon="Check"
              v-if="canApprove(currentDetail) && can('aus_drop_after_sales:approve')"
          >
            去审批
          </el-button>
        </div>
      </template>
    </el-dialog>

    <!-- 客服同意 / 客服拒绝：备注写入售后时间线，拒绝时同步给分销商发送站内信 -->
    <el-dialog
        v-model="customerRemarkVisible"
        :title="customerRemarkForm.action === 'REJECT' ? '拒绝' : '同意'"
        width="480px"
        append-to-body
        destroy-on-close
    >
      <el-form label-position="top">
        <el-form-item :label="customerRemarkForm.action === 'REJECT' ? '拒绝原因' : '备注'"
                      :required="customerRemarkForm.action === 'REJECT'">
          <el-input
              v-model="customerRemarkForm.remark"
              type="textarea"
              :rows="4"
              maxlength="2000"
              show-word-limit
              :placeholder="customerRemarkForm.action === 'REJECT' ? '请填写拒绝原因，将发送给分销商' : '选填，将记录到售后时间线'"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="customerRemarkVisible = false">取消</el-button>
        <el-button :type="customerRemarkForm.action === 'REJECT' ? 'danger' : 'success'"
                   :loading="customerRemarkSubmitting"
                   @click="submitCustomerRemark">
          确定
        </el-button>
      </template>
    </el-dialog>

    <!-- 售后编辑弹窗 -->
    <el-dialog
        v-model="editVisible"
        title="编辑售后工单"
        width="720px"
        destroy-on-close
        class="edit-after-sale-dialog"
    >
      <el-form v-if="editForm" label-width="130px" class="edit-form">
        <el-form-item v-if="editLogisticsOnly">
          <div class="edit-form-tip">
            该工单已审批通过，仅可补录物流信息；Tracking Num 与物流商填写完整后保存即自动置为已完成。
          </div>
        </el-form-item>
        <el-form-item label="售后单号">
          <span class="edit-readonly-text">{{ editForm.afterSaleNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="订单编号">
          <span class="edit-readonly-text">{{ editForm.orderNo || '—' }}</span>
        </el-form-item>
        <el-form-item label="SKU">
          <span class="edit-readonly-text">{{ editForm.sku || '—' }}</span>
        </el-form-item>
        <el-form-item label="售后类型" required>
          <el-select v-model="editForm.afterSaleType" placeholder="请选择售后类型" style="width: 100%"
                     :disabled="editLogisticsOnly" @change="onEditTypeChange">
            <el-option
                v-for="opt in afterSaleTypeOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
            />
          </el-select>
        </el-form-item>
        <!-- 退款类：显示申请金额 -->
        <template v-if="isEditRefund">
          <el-form-item label="申请金额" :required="isEditRefund">
            <el-input-number
                v-model="editForm.applyAmount"
                :min="0"
                :precision="2"
                :step="0.01"
                :disabled="!isEditRefund || editLogisticsOnly"
                style="width: 100%"
                @change="onEditAmountChange"
            />
          </el-form-item>
          <el-form-item label="币种">
            <el-input :model-value="editForm.currency || '—'" disabled/>
          </el-form-item>
          <!-- 退货类（退货退部分款 / 退货退全款）：需记录回寄物流，与重发类共用 Tracking Num / 物流商 -->
          <template v-if="isEditReturn">
            <el-form-item label="Tracking Num">
              <el-input v-model="editForm.trackingNumber" placeholder="请输入退货物流跟踪号" clearable/>
            </el-form-item>
            <el-form-item label="物流商">
              <el-select v-model="editForm.carrierCode" placeholder="请选择物流商" style="width: 100%" clearable>
                <el-option
                    v-for="opt in shippingCodeOptions"
                    :key="opt.value"
                    :label="opt.label"
                    :value="opt.value"
                />
              </el-select>
            </el-form-item>
          </template>
        </template>

        <el-form-item v-if="editForm.vouchers && editForm.vouchers.length" label="售后凭证">
          <div class="voucher-list">
            <div
                v-for="(voucher, index) in editForm.vouchers"
                :key="`edit-voucher-${index}`"
                class="voucher-item"
                @click="openPreview(editForm.vouchers, Number(index))"
            >
              <div class="voucher-preview">
                <template v-if="voucher.type === 'image'">
                  <el-image :src="voucher.url" fit="cover" class="voucher-image"/>
                  <div class="voucher-type">
                    <el-icon>
                      <Picture/>
                    </el-icon>
                  </div>
                </template>
                <template v-else>
                  <div class="video-placeholder">
                    <el-icon class="video-icon">
                      <VideoCamera/>
                    </el-icon>
                    <span class="video-text">视频</span>
                  </div>
                  <div class="voucher-type video">
                    <el-icon>
                      <VideoCamera/>
                    </el-icon>
                  </div>
                </template>
              </div>
              <div class="voucher-name">{{ voucher.name }}</div>
            </div>
          </div>
        </el-form-item>

        <!-- 内部备注：仅管理后台可见，任何状态、任何售后类型都可编辑 -->
        <el-form-item label="内部备注">
          <el-input
              v-model="editForm.internalRemark"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-word-limit
              placeholder="仅管理后台可见，不会展示给分销商"
          />
          <div class="edit-form-tip">该备注仅内部可见，分销商端不会展示。</div>
        </el-form-item>

        <!-- 退款类：是否需要提交审批 -->
        <template v-if="isEditRefund">
          <el-form-item label="是否需要提交审批">
            <el-radio-group v-model="editForm.needsApproval" :disabled="editLogisticsOnly">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item>
            <div class="edit-form-tip">
              选择「是」保存后将向配置邮箱发送审批邮件，列表出现「审批」按钮；选择「否」仅保存数据。
            </div>
          </el-form-item>
        </template>

        <!-- 重发类：物流信息 + 是否已完成 -->
        <template v-else-if="isEditResend">
          <el-form-item v-if="!editLogisticsOnly" label="是否需要审批">
            <el-radio-group v-model="editForm.needsApproval" :disabled="editLogisticsOnly">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item label="Tracking Num">
            <el-input v-model="editForm.trackingNumber" placeholder="请输入物流跟踪号" clearable/>
          </el-form-item>
          <el-form-item label="物流商">
            <el-select v-model="editForm.carrierCode" placeholder="请选择物流商" style="width: 100%" clearable>
              <el-option
                  v-for="opt in shippingCodeOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
              />
            </el-select>
          </el-form-item>
          <el-form-item v-if="!editForm.needsApproval && !editLogisticsOnly" label="是否已完成">
            <el-radio-group v-model="editForm.completed">
              <el-radio :value="true">是</el-radio>
              <el-radio :value="false">否</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="!editLogisticsOnly">
            <div class="edit-form-tip">
              审批通过后填写 Tracking Num 并选择物流商，保存后自动置为已完成。
            </div>
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editSubmitting" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 凭证预览弹窗：支持缩放与左右切换凭证 -->
    <FileViewer
        v-model="previewVisible"
        :file-array="previewFiles"
        :initial-index="previewIndex"
    />

    <!-- 订单审批弹窗 - 优化版 -->
    <el-dialog
        v-model="approvalVisible"
        title="售后订单审批"
        width="820px"
        top="6vh"
        destroy-on-close
        :close-on-click-modal="false"
        class="approval-dialog-wrapper"
    >
      <div v-if="currentApprovalItem" class="approval-dialog">
        <!-- 顶部订单信息卡片 -->
        <div class="approval-header-card">
          <div class="order-basic-info">
            <div class="order-id-section">
              <span class="order-label">售后单号</span>
              <span class="order-value highlight">{{ currentApprovalItem.afterSaleNo }}</span>
            </div>
            <div class="order-status-badge">
              <el-tag
                  :type="getApprovalStatusType(currentApprovalItem.approvalStatus, currentApprovalItem.needsApproval)"
                  size="large"
                  effect="dark"
              >
                {{ getApprovalStatusText(currentApprovalItem.approvalStatus, currentApprovalItem.needsApproval) }}
              </el-tag>
            </div>
          </div>

          <div class="order-detail-grid">
            <div class="detail-item span-2">
              <span class="item-label">订单编号</span>
              <span class="item-value">{{ currentApprovalItem.orderNo }}</span>
            </div>
            <div class="detail-item span-2">
              <span class="item-label">商品名称</span>
              <span class="item-value">{{ currentApprovalItem.title }}</span>
            </div>
            <div class="detail-item">
              <span class="item-label">售后类型</span>
              <span class="item-value">{{ currentApprovalItem.type || '—' }}</span>
            </div>
            <div class="detail-item">
              <span class="item-label">申请金额</span>
              <span class="item-value amount">{{
                  formatOrderPrice(currentApprovalItem.amount, currentApprovalItem.currency)
                }}</span>
            </div>
            <div class="detail-item">
              <span class="item-label">申请人</span>
              <span class="item-value">{{ currentApprovalItem.applicant }}</span>
            </div>
            <div class="detail-item">
              <span class="item-label">售后原因</span>
              <span class="item-value">{{ currentApprovalItem.reasonText }}</span>
            </div>
          </div>
        </div>

        <!-- 审批操作区域 -->
        <div class="approval-action-section">
          <div class="section-title">
            <el-icon class="title-icon">
              <DocumentChecked/>
            </el-icon>
            <span>审批决定</span>
          </div>

          <div class="approval-options">
            <div
                class="approval-option"
                :class="{ 'active': approvalForm.action === 'approve' }"
                @click="approvalForm.action = 'approve'"
            >
              <div class="option-icon approve">
                <el-icon>
                  <CircleCheck/>
                </el-icon>
              </div>
              <div class="option-content">
                <div class="option-title">通过审批</div>
                <div class="option-desc">同意该售后申请，进入处理流程</div>
              </div>
              <div class="option-check">
                <el-icon v-if="approvalForm.action === 'approve'"><Select/></el-icon>
              </div>
            </div>

            <div
                class="approval-option reject-option"
                :class="{ 'active': approvalForm.action === 'reject' }"
                @click="approvalForm.action = 'reject'"
            >
              <div class="option-icon reject">
                <el-icon>
                  <CircleClose/>
                </el-icon>
              </div>
              <div class="option-content">
                <div class="option-title">驳回申请</div>
                <div class="option-desc">拒绝该售后申请，流程将直接关闭</div>
              </div>
              <div class="option-check">
                <el-icon v-if="approvalForm.action === 'reject'"><Select/></el-icon>
              </div>
            </div>
          </div>
        </div>

        <!-- 审批意见区域 -->
        <div class="approval-comment-section">
          <div class="section-title">
            <el-icon class="title-icon">
              <ChatLineSquare/>
            </el-icon>
            <span>审批意见</span>
            <span class="required-mark" v-if="approvalForm.action === 'reject'">*</span>
          </div>

          <div class="comment-input-wrapper">
            <el-input
                v-model="approvalForm.comment"
                type="textarea"
                :rows="4"
                :placeholder="approvalForm.action === 'approve' ? '请输入审批意见（选填）' : '请填写驳回理由（必填）'"
                class="comment-textarea"
                maxlength="200"
                show-word-limit
            />

            <div class="quick-comments" v-if="approvalForm.action === 'reject'">
              <div class="quick-comment-title">常用驳回理由：</div>
              <div class="quick-comment-tags">
                <el-tag
                    v-for="reason in commonRejectReasons"
                    :key="reason"
                    class="quick-tag"
                    @click="approvalForm.comment = reason"
                >
                  {{ reason }}
                </el-tag>
              </div>
            </div>
          </div>
        </div>

        <!-- 底部操作按钮 -->
        <div class="approval-footer">
          <div class="footer-info">
            <el-icon class="info-icon">
              <InfoFilled/>
            </el-icon>
            <span>审批后将不可撤销，请谨慎操作</span>
          </div>
          <div class="footer-actions">
            <el-button @click="approvalVisible = false" size="large">取消</el-button>
            <el-button
                :type="approvalForm.action === 'reject' ? 'danger' : 'primary'"
                @click="submitApproval"
                :disabled="approvalForm.action === 'reject' && !approvalForm.comment.trim()"
                size="large"
                :loading="submitting"
            >
              <el-icon>
                <Check/>
              </el-icon>
              确认{{ approvalForm.action === 'approve' ? '通过' : '驳回' }}
            </el-button>
          </div>
        </div>
      </div>
    </el-dialog>
  </AdminPageShell>
</template>

<script setup lang="ts">
import {computed, nextTick, onMounted, ref} from 'vue'
import {useRoute} from 'vue-router'
import {ElMessage, ElMessageBox} from 'element-plus'
import type {AfterSaleApprovalStatus, AfterSaleRecord, AfterSaleReplyStatus} from '@/types/afterSale'
import {
  isRefundAfterSaleType,
  isResendAfterSaleType,
  isReturnAfterSaleType,
  type UpdateAdminAfterSalePayload
} from '@/types/afterSale'
import {
  approveAdminAfterSale,
  fetchAdminAfterSaleDetail,
  fetchAdminAfterSales,
  submitAdminAfterSaleCustomerRemark,
  updateAdminAfterSale,
  updateAdminAfterSaleRemark
} from '@/api/afterSale'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import FileViewer from '@/components/file/FileViewer.vue'
import {adminServerPagination} from '@/admin-console/composables/useAdminPagination'
import {getDictOptions} from '@/admin-console/utils/dict'
import {
  ChatLineSquare,
  Check,
  CircleCheck,
  CircleClose,
  Clock,
  DocumentChecked,
  Download,
  InfoFilled,
  Picture,
  Refresh,
  Search,
  Select,
  VideoCamera
} from '@element-plus/icons-vue'
import {formatOrderPrice as formatOrderPriceByCurrency} from "@/utils/orderPrice.ts";
import {type AfterSaleTimelineResolvers, type AfterSaleTimelineTexts, buildTimelineRows,} from "@/utils/afterSaleTimeline";
import {can} from "@/admin-console/utils/permission.ts";

/** 售后类型 / 售后原因 / 物流商字典编码 */
const DICT_AFTER_SALES_TYPE = 'aus_drop_after_sales_type'
const DICT_AFTER_SALES_REASON = 'aus_drop_after_sales_reason'
const DICT_SHIPPING_CODE = 'aus_drop_shipping_code'

/** 字典 aus_drop_after_sales_type 未配置数据项时的兜底选项（编码与后端约定一致） */
const AFTER_SALE_TYPE_FALLBACK: { label: string; value: number }[] = [
  {label: '部分退款', value: 1},
  {label: '全额退款', value: 2},
  {label: '退货退部分款', value: 3},
  {label: '退货退全款', value: 4},
  {label: '重发', value: 5},
  {label: '补发配件', value: 6},
]

const approvalStatusOptions = [{label: '全部', value: 'all'}, {label: '待审批', value: 'pending'}, {
  label: '已通过',
  value: 'approved'
}, {label: '已驳回', value: 'rejected'}]

/** 回复状态：已回复 = 客服最近一次拒绝不早于分销商最近一次提交 / 编辑；未回复 = 之后分销商又有变更 */
const replyStatusOptions = [{label: '全部', value: 'all'}, {label: '未回复', value: 'UNREPLIED'}, {
  label: '已回复',
  value: 'REPLIED'
}]

const afterSaleTypeOptions = ref<{ label: string; value: number }[]>([...AFTER_SALE_TYPE_FALLBACK])
const shippingCodeOptions = ref<{ label: string; value: string }[]>([])
const afterSaleReasonOptions = ref<{ label: string; value: string }[]>([])

const route = useRoute()
const activeType = ref<number | 'all'>('all')
const activeApprovalStatus = ref((() => {
  const raw = String(route.query.approvalStatus || '').toLowerCase()
  if (raw === 'pending' || raw === 'approved' || raw === 'rejected') return raw
  return 'all'
})())
const activeReplyStatus = ref<'all' | AfterSaleReplyStatus>((() => {
  const raw = String(route.query.replyStatus || '').toUpperCase()
  if (raw === 'REPLIED' || raw === 'UNREPLIED') return raw
  return 'all'
})())
const filters = ref({afterSaleNo: '', orderNo: '', email: ''})
const selectedRows = ref<any[]>([])
const detailVisible = ref(false)
const currentDetail = ref<any>(null)
const previewVisible = ref(false)
/** 预览中的凭证；fileType 决定 FileViewer 用图片还是视频方式渲染 */
const previewFiles = ref<{ fileUrl: string; fileName: string; fileType: 'image' | 'video' }[]>([])
const previewIndex = ref(0)
const approvalVisible = ref(false)
const currentApprovalItem = ref<any>(null)
const approvalForm = ref({action: 'approve', comment: ''})
const submitting = ref(false)
/** 客服同意 / 客服拒绝弹窗 */
const customerRemarkVisible = ref(false)
const customerRemarkSubmitting = ref(false)
const customerRemarkForm = ref<{ action: 'AGREE' | 'REJECT'; remark: string }>({action: 'AGREE', remark: ''})
/** 详情弹窗右侧「客服备注」的编辑态与草稿 */
const isEditingCustomerRemark = ref(false)
const customerRemarkDraft = ref('')
const customerRemarkSaving = ref(false)
const editVisible = ref(false)
const editSubmitting = ref(false)
const editForm = ref<any>(null)
/** 已审批通过的重发/补发配件工单：仅允许补录物流信息，其余字段锁定 */
const editLogisticsOnly = ref(false)
const commonRejectReasons = ['已超过售后期限', '商品无质量问题', '影响二次销售', '非本店购买的商品', '已协商解决']

const isEditRefund = computed(() => isRefundAfterSaleType(editForm.value?.afterSaleType))
const isEditResend = computed(() => isResendAfterSaleType(editForm.value?.afterSaleType))
/** 退货类：需要记录回寄物流（Tracking Num + 物流商） */
const isEditReturn = computed(() => isReturnAfterSaleType(editForm.value?.afterSaleType))

/** 时间线行的中文文案 */
const TIMELINE_TEXTS: AfterSaleTimelineTexts = {
  type: '售后类型',
  amount: '退款金额',
  reason: '售后原因',
  applyRemark: '售后详情',
  tracking: 'Tracking Num',
  carrier: '物流商',
  remark: '备注',
  approvalComment: '审批意见',
  content: '操作说明',
}

/** 详情时间线：同一个售后单号的记录，按创建时间倒序 */
const detailTimeline = computed(() => {
  const detail = currentDetail.value
  if (!detail) return []
  const pick: AfterSaleTimelineResolvers = {
    type: typeLabel,
    reason: reasonLabel,
    amount: (value, currency) => formatOrderPrice(value, currency || detail.currency),
  }
  const nodes = (detail.timeline || []) as any[]
  if (!nodes.length) {
    // 历史工单无流水：按当前工单快照兜底渲染一个节点
    return [{
      key: String(detail.id),
      timestamp: detail.createdAt || '',
      actionLabel: '当前状态',
      operator: '',
      rows: buildTimelineRows({
        action: 'AFTER_SALE_CREATE',
        afterSaleType: detail.afterSaleTypeCode,
        reason: detail.reasonCode,
        applyAmount: detail.amount,
        currency: detail.currency,
        applyRemark: detail.applyRemark,
      }, TIMELINE_TEXTS, pick),
      vouchers: detail.vouchers || [],
    }]
  }
  return nodes.map((node, index) => ({
    key: String(node.id ?? index),
    timestamp: node.createTime || '',
    actionLabel: node.actionLabel || '',
    // 分销商提交的节点（含买家ID）展示买家ID，管理后台节点展示操作人账号
    operator: node.buyerId || node.operatorName || '',
    rows: buildTimelineRows(node, TIMELINE_TEXTS, pick),
    vouchers: ((node.vouchers || []) as any[]).map((voucher: any) => ({
      ...voucher,
      type: voucher.mediaType === 'VIDEO' ? 'video' : 'image',
      name: voucher.originalFilename,
    })),
  }))
})

/** 详情弹窗右侧「客服备注」：只展示最新一条客服同意 / 客服拒绝时填写的备注 */
const latestCustomerRemark = computed(() => {
  const nodes = (currentDetail.value?.customerRemarks || []) as any[]
  const latest = nodes.find((node) => String(node.remark || '').trim())
  return String(latest?.remark || '').trim()
})

async function loadDictOptions() {
  const [types, shippingCodes, reasons] = await Promise.all([
    getDictOptions(DICT_AFTER_SALES_TYPE).catch(() => []),
    getDictOptions(DICT_SHIPPING_CODE).catch(() => []),
    getDictOptions(DICT_AFTER_SALES_REASON).catch(() => []),
  ])
  const typeOptions = (types || [])
      .map((item) => ({label: item.value, value: Number(item.key)}))
      .filter((item) => Number.isFinite(item.value))
  if (typeOptions.length) afterSaleTypeOptions.value = typeOptions
  shippingCodeOptions.value = (shippingCodes || []).map((item) => ({label: item.value, value: item.key}))
  afterSaleReasonOptions.value = (reasons || []).map((item) => ({label: item.value, value: item.key}))
}

function typeLabel(code: unknown) {
  if (code === null || code === undefined || code === '') return '—'
  const matched = afterSaleTypeOptions.value.find((opt) => opt.value === Number(code))
  return matched?.label || String(code)
}

function reasonLabel(code: unknown) {
  if (code === null || code === undefined || code === '') return '—'
  const matched = afterSaleReasonOptions.value.find((opt) => opt.value === String(code))
  return matched?.label || String(code)
}

function getAfterSaleTypeTagType(code: unknown) {
  const numeric = Number(code)
  if (numeric === 5 || numeric === 6) return 'success'
  if (numeric === 3 || numeric === 4) return 'warning'
  return 'info'
}

function normalizeApprovalStatus(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'APPROVED') return 'approved'
  if (value === 'REJECTED') return 'rejected'
  return 'pending'
}

function normalizeStatus(status: unknown) {
  const value = String(status || '').toUpperCase()
  if (value === 'PROCESSED') return '已处理'
  if (value === 'PROCESSING') return '处理中'
  return '待处理'
}

function normalizeRecord(record: AfterSaleRecord): any {
  return {
    ...record,
    id: String(record.id ?? record.afterSaleNo ?? ''),
    afterSaleNo: record.afterSaleNo || '',
    orderNo: record.orderNo || String(record.orderPkId || '—'),
    sku: record.sku || '',
    title: record.skuTitle || '—',
    afterSaleTypeCode: record.afterSaleType ?? null,
    type: typeLabel(record.afterSaleType),
    reasonCode: record.reason ?? null,
    reasonText: reasonLabel(record.reason),
    status: normalizeStatus(record.afterSaleStatus),
    afterSaleStatus: String(record.afterSaleStatus || '').toUpperCase(),
    approvalStatus: normalizeApprovalStatus(record.approvalStatus),
    needsApproval: Boolean(record.needsApproval),
    trackingNumber: record.trackingNumber || '',
    carrierCode: record.carrierCode || '',
    carrierName: record.carrierName || '',
    duplicateOrderNo: Boolean(record.duplicateOrderNo),
    amount: record.applyAmount ?? 0,
    currency: record.currency || '',
    applyRemark: record.applyRemark || '',
    applicant: record.applicantName || '—',
    email: record.applicantEmail || '—',
    createdAt: record.createTime || '—',
    /** 列表与详情展示的最新一条客服备注 */
    remark: record.remark || '',
    /** 编辑弹窗「内部备注」，来自 ds_after_sale.internal_remark，不展示给分销商 */
    internalRemark: record.internalRemark || '',
    customerRemarks: record.customerRemarks || [],
    /** 回复状态与两个时间由后端按售后时间线推导，不落库 */
    distributorEditTime: record.distributorEditTime || '',
    csReplyTime: record.csReplyTime || '',
    replyStatus: record.replyStatus === 'REPLIED' ? 'REPLIED' : 'UNREPLIED',
    approvalComment: record.approvalRemark || '',
    approver: record.approverName || '',
    approvedAt: record.approvalTime || '',
    vouchers: (record.vouchers || []).map((voucher) => ({
      ...voucher,
      type: voucher.mediaType === 'VIDEO' ? 'video' : 'image',
      name: voucher.originalFilename,
    })),
  }
}

function formatOrderPrice(amount?: number, itemCurrencyCode?: string) {
  return formatOrderPriceByCurrency(amount, itemCurrencyCode)
}

function buildParams(pageNum: number, pageSize: number) {
  return {
    pageNum,
    pageSize,
    afterSaleType: activeType.value === 'all' ? undefined : Number(activeType.value),
    approvalStatus: activeApprovalStatus.value === 'all' ? undefined : activeApprovalStatus.value.toUpperCase() as AfterSaleApprovalStatus,
    replyStatus: activeReplyStatus.value === 'all' ? undefined : activeReplyStatus.value,
    afterSaleNo: filters.value.afterSaleNo.trim() || undefined,
    orderNo: filters.value.orderNo.trim() || undefined,
    applicantEmail: filters.value.email.trim() || undefined
  }
}

const pager = adminServerPagination(async (pageNum, pageSize) => {
  const result = await fetchAdminAfterSales(buildParams(pageNum, pageSize))
  return {...result, records: result.records.map(normalizeRecord)}
})

function onSearch() {
  pager.resetPage()
}

function onReset() {
  filters.value = {afterSaleNo: '', orderNo: '', email: ''};
  activeType.value = 'all';
  activeApprovalStatus.value = 'all';
  activeReplyStatus.value = 'all';
  pager.resetPage()
}

function onSelectionChange(selection: any[]) {
  selectedRows.value = selection
}

function updateLoadedRow(updated: AfterSaleRecord) {
  const normalized = normalizeRecord(updated)
  const index = pager.records.value.findIndex((row: any) => row.id === normalized.id)
  if (index >= 0) pager.records.value.splice(index, 1, {...pager.records.value[index], ...normalized})
  if (currentDetail.value?.id === normalized.id) currentDetail.value = {...currentDetail.value, ...normalized}
}

async function showDetail(row: any) {
  try {
    currentDetail.value = normalizeRecord(await fetchAdminAfterSaleDetail(row.id));
    isEditingCustomerRemark.value = false;
    customerRemarkDraft.value = '';
    detailVisible.value = true
  } catch {
    ElMessage.error('获取售后详情失败')
  }
}

/** 进入客服备注编辑态，草稿从最新一条客服备注回填 */
function startEditCustomerRemark() {
  if (!currentDetail.value) return
  if (currentDetail.value.afterSaleStatus === 'PROCESSED') {
    ElMessage.warning('已完成的售后工单不可编辑客服备注')
    return
  }
  customerRemarkDraft.value = latestCustomerRemark.value
  isEditingCustomerRemark.value = true
  nextTick(() => document.querySelector<HTMLTextAreaElement>('.detail-customer-remark__edit textarea')?.focus())
}

/** 保存客服备注：内容有变化时才向后端追加一条 */
async function saveCustomerRemark() {
  const detail = currentDetail.value
  if (!detail || !isEditingCustomerRemark.value || customerRemarkSaving.value) return
  const content = customerRemarkDraft.value.trim()
  if (!content || content === latestCustomerRemark.value) {
    isEditingCustomerRemark.value = false
    return
  }
  customerRemarkSaving.value = true
  try {
    updateLoadedRow(await updateAdminAfterSaleRemark(detail.id, {remark: content}))
    isEditingCustomerRemark.value = false
    ElMessage.success('客服备注保存成功')
  } catch { /* interceptor displays the error */
  } finally {
    customerRemarkSaving.value = false
  }
}

/** 打开客服同意 / 客服拒绝弹窗：同意备注选填，拒绝备注必填 */
function openCustomerRemarkDialog(action: 'AGREE' | 'REJECT') {
  if (!currentDetail.value) return
  customerRemarkForm.value = {action, remark: ''}
  customerRemarkVisible.value = true
}

async function submitCustomerRemark() {
  const detail = currentDetail.value
  if (!detail) return
  const {action, remark} = customerRemarkForm.value
  const content = String(remark || '').trim()
  if (action === 'REJECT' && !content) {
    ElMessage.warning('客服拒绝必须填写备注')
    return
  }
  customerRemarkSubmitting.value = true
  try {
    updateLoadedRow(await submitAdminAfterSaleCustomerRemark(detail.id, {action, remark: content}));
    customerRemarkVisible.value = false
    ElMessage.success(action === 'REJECT' ? '已拒绝并通知分销商' : '已记录客服备注')
  } catch { /* interceptor displays the error */
  } finally {
    customerRemarkSubmitting.value = false
  }
}

/** 列表「审批」按钮：仅需要审批且尚未完成的工单可审批 */
function canApprove(row: any) {
  if (!row?.needsApproval) return false
  if (row.afterSaleStatus === 'PROCESSED') return false
  return row.approvalStatus === 'pending' || row.approvalStatus === 'rejected'
}

/** 已审批通过的处理中工单：仅重发/补发配件类可补录物流信息 */
function isLogisticsEditAllowed(row: any) {
  return row?.approvalStatus === 'approved'
      && row?.afterSaleStatus === 'PROCESSING'
      && isResendAfterSaleType(row?.afterSaleTypeCode)
}

/** 打开编辑弹窗：未审批通过可改全部字段；已审批通过仅重发/补发配件可补录物流 */
function openEditDialog(row: any) {
  if (row.afterSaleStatus === 'PROCESSED') {
    ElMessage.warning('已完成的售后工单不可编辑')
    return
  }
  if (row.approvalStatus === 'approved' && !isLogisticsEditAllowed(row)) {
    ElMessage.warning('已审批通过的售后工单仅支持重发/补发配件类补录物流信息')
    return
  }
  editLogisticsOnly.value = isLogisticsEditAllowed(row)
  editForm.value = {
    id: row.id,
    afterSaleNo: row.afterSaleNo,
    orderNo: row.orderNo,
    sku: row.sku,
    currency: row.currency,
    afterSaleType: row.afterSaleTypeCode ?? null,
    applyAmount: Number(row.amount) || 0,
    needsApproval: Boolean(row.needsApproval),
    completed: row.afterSaleStatus === 'PROCESSED',
    trackingNumber: row.trackingNumber || '',
    carrierCode: row.carrierCode || '',
    internalRemark: row.internalRemark || '',
    // 只读展示申请时提交的凭证，便于编辑时结合证据判断
    vouchers: row.vouchers || [],
  }
  editVisible.value = true
}

function onEditTypeChange(code: number) {
  const form = editForm.value
  if (!form) return
  form.completed = false
  if (isRefundAfterSaleType(code)) {
    // 选择退款类且已填写退款金额时自动勾选「需要审批」
    if (Number(form.applyAmount) > 0) form.needsApproval = true
  } else {
    form.applyAmount = 0
  }
}

function onEditAmountChange(value: number | undefined) {
  const form = editForm.value
  if (form && isEditRefund.value && Number(value) > 0) form.needsApproval = true
}

async function submitEdit() {
  const form = editForm.value
  if (!form) return
  if (!form.afterSaleType) {
    ElMessage.warning('请选择售后类型')
    return
  }
  const refund = isRefundAfterSaleType(form.afterSaleType)
  const resend = isResendAfterSaleType(form.afterSaleType)
  // 退货类与重发类都需要回寄 / 寄出物流信息
  const logistics = resend || isReturnAfterSaleType(form.afterSaleType)
  const carrier = shippingCodeOptions.value.find((opt) => opt.value === form.carrierCode)
  // 内部备注任何编辑场景都可保存；传空串表示清空
  const internalRemark = String(form.internalRemark || '').trim()
  let payload: UpdateAdminAfterSalePayload
  if (editLogisticsOnly.value) {
    // 已审批通过：只提交物流字段，其余字段后端会忽略；内部备注依然允许补充
    if (!String(form.trackingNumber || '').trim() || !form.carrierCode) {
      ElMessage.warning('补录物流需填写 Tracking Num 并选择物流商')
      return
    }
    payload = {
      afterSaleType: Number(form.afterSaleType),
      trackingNumber: String(form.trackingNumber).trim(),
      carrierCode: form.carrierCode,
      carrierName: carrier?.label || undefined,
      internalRemark,
    }
  } else {
    if (refund && form.needsApproval && !(Number(form.applyAmount) > 0)) {
      ElMessage.warning('提交审批的退款金额必须大于 0')
      return
    }
    if (resend && !form.needsApproval && form.completed
        && (!String(form.trackingNumber || '').trim() || !form.carrierCode)) {
      ElMessage.warning('标记已完成需填写 Tracking Num 并选择物流商')
      return
    }
    payload = {
      afterSaleType: Number(form.afterSaleType),
      applyAmount: refund ? Number(form.applyAmount) || 0 : 0,
      needsApproval: Boolean(form.needsApproval),
      completed: resend && !form.needsApproval ? Boolean(form.completed) : false,
      trackingNumber: logistics ? String(form.trackingNumber || '').trim() || undefined : undefined,
      carrierCode: logistics ? form.carrierCode || undefined : undefined,
      carrierName: logistics ? carrier?.label || undefined : undefined,
      internalRemark,
    }
  }
  editSubmitting.value = true
  try {
    updateLoadedRow(await updateAdminAfterSale(form.id, payload))
    editVisible.value = false
    await pager.load()
    if (editLogisticsOnly.value) {
      ElMessage.success('物流信息已保存')
    } else {
      ElMessage.success(form.needsApproval ? '售后工单已保存，等待审批' : '售后工单已保存')
    }
  } finally {
    editSubmitting.value = false
  }
}

function openApprovalDialog(row: any) {
  currentApprovalItem.value = row;
  approvalForm.value = {action: 'approve', comment: ''};
  approvalVisible.value = true
}

async function submitApproval() {
  if (!currentApprovalItem.value) return
  const comment = approvalForm.value.comment.trim()
  if (approvalForm.value.action === 'reject' && !comment) {
    ElMessage.warning('请填写驳回理由');
    return
  }
  const item = currentApprovalItem.value
  const approving = approvalForm.value.action === 'approve'
  const summary = `${item.afterSaleNo || ''}（${item.type || '售后'}，${formatOrderPrice(item.amount, item.currency)}）`
  try {
    await ElMessageBox.confirm(
      approving
        ? `确认通过售后单 ${summary}？审批后不可撤销。${comment ? `审批意见：${comment}` : ''}`
        : `确认驳回售后单 ${summary}？驳回理由：${comment}。审批后不可撤销。`,
      approving ? '确认通过' : '确认驳回',
      {
        type: 'warning',
        confirmButtonText: approving ? '确认通过' : '确认驳回',
        cancelButtonText: '取消',
        ...(approving ? {} : {confirmButtonClass: 'el-button--danger'}),
      },
    )
  } catch {
    return
  }
  submitting.value = true
  try {
    const action = approving ? 'APPROVE' : 'REJECT'
    updateLoadedRow(await approveAdminAfterSale(item.id, {
      action,
      remark: comment || undefined
    }))
    approvalVisible.value = false;
    await pager.load();
    ElMessage.success(action === 'APPROVE' ? '审批通过，售后单已完结' : '审批已驳回')
  } finally {
    submitting.value = false
  }
}

function toCsvCell(value: unknown) {
  const text = String(value ?? '')
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(safeText) ? `"${safeText.replace(/"/g, '""')}"` : safeText
}

function exportAfterSales() {
  if (!selectedRows.value.length) {
    ElMessage.warning('请至少选择一条售后单');
    return
  }
  const headers = ['售后单号', '订单编号', 'SKU', '售后类型', '审批状态', '售后状态', '金额', '申请人', '邮箱', '申请时间', '客服备注', '凭证链接']
  const rows = selectedRows.value.map((row) => [
    row.afterSaleNo || row.id,
    row.orderNo,
    row.sku,
    row.type,
    getApprovalStatusText(row.approvalStatus, row.needsApproval),
    row.status,
    row.amount,
    row.applicant,
    row.email,
    row.createdAt,
    row.remark,
    Array.isArray(row.vouchers)
        ? row.vouchers.map((voucher: { url?: unknown }) => String(voucher.url || '').trim()).filter(Boolean).join('\n')
        : '',
  ].map(toCsvCell).join(','))
  const csv = [headers.map(toCsvCell).join(','), ...rows].join('\n')
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['﻿' + csv], {type: 'text/csv;charset=utf-8;'}));
  link.download = `售后单_${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
  ElMessage.success(`已导出 ${selectedRows.value.length} 条售后单`)
}

function getApprovalStatusText(status: string, needsApproval?: boolean) {
  if (!needsApproval && status === 'pending') return '无需审批'
  return ({pending: '待审批', approved: '已通过', rejected: '已驳回'} as Record<string, string>)[status] || status
}

function getApprovalStatusType(status: string, needsApproval?: boolean) {
  if (!needsApproval && status === 'pending') return 'info'
  return ({pending: 'warning', approved: 'success', rejected: 'danger'} as Record<string, string>)[status] || 'info'
}

/** 回复状态文案：已回复 / 未回复 */
function getReplyStatusText(status: string) {
  return status === 'REPLIED' ? '已回复' : '未回复'
}

function openPreview(vouchers: any[], index = 0) {
  previewFiles.value = vouchers
      .map((voucher) => ({
        fileUrl: String(voucher?.url || ''),
        fileName: String(voucher?.name || voucher?.originalFilename || ''),
        fileType: voucher?.type === 'video' ? 'video' as const : 'image' as const,
      }))
      .filter((item) => !!item.fileUrl)
  previewIndex.value = index
  previewVisible.value = true
}

onMounted(async () => {
  // 先加载字典，保证首屏的售后类型 / 售后原因名称可正确展示
  await loadDictOptions()
  void pager.load()
})
</script>

<style scoped>
/* 自适应筛选表单 */
.filter-form.adaptive {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: flex-end;
  padding: 16px 0;
}

.filter-form.adaptive :deep(.el-form-item) {
  flex: 1 1 220px;
  min-width: 0;
  margin: 0;
}

.filter-form.adaptive :deep(.el-form-item__content) {
  flex: 1;
  min-width: 0;
}

.form-control {
  width: 100%;
}

/* 自适应操作按钮区域 */
.filter-form.adaptive :deep(.el-form-item.form-actions) {
  flex: 0 0 auto;
}

.form-actions.adaptive :deep(.el-form-item__content) {
  display: flex;
  gap: 8px;
  padding-bottom: 2px;
}

/* 表格样式优化 */
:deep(.el-table__header-wrapper) {
  position: sticky;
  top: 0;
  z-index: 10;
}

:deep(.el-table__body-wrapper) {
  max-height: 520px;
  overflow-x: auto;
  overflow-y: auto;
}

.amount-text {
  font-family: var(--font-sans);
  font-size: var(--font-size-price-md);
  font-weight: 700;
  line-height: 1.2;
  color: var(--el-color-danger);
}

/* 同一订单号存在多条未删除售后记录时标红 */
.order-no-duplicate {
  color: var(--el-color-danger);
  font-weight: 700;
}

.empty-value {
  color: var(--el-text-color-placeholder);
}

/* 详情弹窗 - 售后时间线 */
.detail-timeline {
  margin-bottom: 24px;
  padding: 16px 16px 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  background-color: var(--el-fill-color-blank);
}

.detail-timeline__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.detail-timeline__title .el-icon {
  color: var(--el-color-primary);
}

.timeline-card {
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  background-color: var(--el-fill-color-light);
}

.timeline-card__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 6px;
}

.timeline-card__action {
  color: var(--el-text-color-primary);
  font-size: 14px;
  font-weight: 600;
}

.timeline-card__operator {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.timeline-card__row {
  display: flex;
  gap: 12px;
  line-height: 1.8;
}

.timeline-card__label {
  flex: 0 0 88px;
  color: var(--el-text-color-secondary);
  font-size: 13px;
}

.timeline-card__value {
  flex: 1;
  min-width: 0;
  color: var(--el-text-color-primary);
  font-size: 13px;
  /* 保留备注 / 审批意见 / 处理说明中录入的换行与缩进 */
  white-space: pre-wrap;
  word-break: break-word;
}

.timeline-card__value--amount {
  color: var(--el-color-danger);
  font-weight: 700;
}

.timeline-vouchers {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}

/* 编辑弹窗 */
.edit-form .edit-readonly-text {
  color: var(--el-text-color-primary);
  font-weight: 500;
}

.edit-form-tip {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

/* 详情弹窗样式：弹窗本体（固定高度、内容区滚动、按钮常驻底部）
   写在文件末尾的非 scoped 样式块里（见 .after-sale-detail-dialog），
   因为 el-dialog 的内容由 teleport 渲染，scoped 样式命中不到。 */

.detail-container {
  padding: 0;
}

.detail-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

.detail-descriptions {
  margin-bottom: 24px;
}

:deep(.detail-label) {
  width: 100px;
  font-weight: 600;
  background-color: var(--el-fill-color-light);
}

.detail-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

/* 审批信息样式 */
.approval-info {
  padding: 8px 0;
  line-height: 1.8;
}

.approval-info p {
  margin: 4px 0;
}

/* 售后凭证样式 */
.voucher-section {
  padding: 8px 0;
}

.voucher-list {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.voucher-item {
  width: 120px;
  cursor: pointer;
  transition: all 0.3s ease;
}

.voucher-item:hover {
  transform: translateY(-4px);
}

.voucher-preview {
  position: relative;
  width: 130px;
  height: 90px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  background-color: var(--el-fill-color-light);
}

.voucher-image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.video-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: white;
}

.video-icon {
  font-size: 24px;
  margin-bottom: 4px;
}

.video-text {
  font-size: 13px;
}

.voucher-type {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background-color: rgba(0, 0, 0, 0.6);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
}

.voucher-type.video {
  background-color: rgba(64, 158, 255, 0.8);
}

.voucher-name {
  margin-top: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.voucher-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 12px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

/* 凭证预览弹窗已改用 FileViewer（支持缩放与左右切换），原 carousel 样式移除 */

/* 审批弹窗优化样式 */
.approval-dialog-wrapper :deep(.el-dialog__header) {
  padding: 20px 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  margin: 0;
}

.approval-dialog-wrapper :deep(.el-dialog__body) {
  padding: 0;
}

.approval-dialog-wrapper :deep(.el-dialog__headerbtn) {
  top: 20px;
  right: 24px;
}

.approval-dialog {
  padding: 0;
}

/* 顶部订单信息卡片 */
.approval-header-card {
  background: linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%);
  border-radius: 12px;
  padding: 20px;
  margin: 20px 24px 0;
  border: 1px solid var(--el-border-color-lighter);
}

.order-basic-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-bottom: 18px;
}

.order-id-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.order-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  font-weight: 500;
}

.order-value {
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.order-value.highlight {
  color: var(--el-color-primary);
  font-family: 'Monaco', 'Menlo', monospace;
  letter-spacing: 0.5px;
  word-break: break-all;
}

/* 状态徽标：全局 .admin-shell__content .el-tag 把底色置为 transparent，
   dark 效果的白字会直接消失，这里用更高优先级把实底色补回来 */
.order-status-badge :deep(.el-tag) {
  height: 30px;
  padding: 0 16px;
  border: none;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 600;
  color: #fff !important;
  background-color: var(--el-color-info);
}

.order-status-badge :deep(.el-tag--primary) {
  background-color: var(--el-color-primary);
}

.order-status-badge :deep(.el-tag--success) {
  background-color: var(--el-color-success);
}

.order-status-badge :deep(.el-tag--warning) {
  background-color: var(--el-color-warning);
}

.order-status-badge :deep(.el-tag--danger) {
  background-color: var(--el-color-danger);
}

.order-detail-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.detail-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.detail-item.span-2 {
  grid-column: 1 / -1;
}

.item-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.item-value {
  font-size: 14px;
  color: var(--el-text-color-primary);
  font-weight: 500;
  word-break: break-word;
}

.item-value.amount {
  color: var(--el-color-danger);
  font-weight: 600;
  font-size: 14px;
}

/* 审批操作区域 */
.approval-action-section {
  padding: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.section-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 16px;
}

.title-icon {
  color: var(--el-color-primary);
  font-size: 16px;
}

.required-mark {
  color: var(--el-color-danger);
  font-size: 14px;
}

.approval-options {
  display: flex;
  flex-direction: row;
  gap: 16px;
  align-items: stretch;
}

.approval-option {
  position: relative;
  flex: 1 1 0;
  min-width: 0;
  display: flex;
  align-items: flex-start;
  padding: 18px;
  border: 2px solid var(--el-border-color);
  border-radius: 12px;
  cursor: pointer;
  transition: all 0.3s ease;
  background-color: #fff;
}

.approval-option:hover {
  border-color: var(--el-color-primary-light-5);
  background-color: var(--el-color-primary-light-9);
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08);
}

.approval-option.active {
  border-color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
  box-shadow: 0 4px 16px rgba(var(--el-color-primary-rgb), 0.2);
}

.approval-option.reject-option:hover {
  border-color: var(--el-color-danger-light-5);
  background-color: var(--el-color-danger-light-9);
}

.approval-option.reject-option.active {
  border-color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
  box-shadow: 0 4px 16px rgba(var(--el-color-danger-rgb), 0.2);
}

.approval-option.reject-option.active .option-check {
  background-color: var(--el-color-danger);
}

.option-icon {
  flex: none;
  width: 42px;
  height: 42px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-right: 12px;
  font-size: 22px;
}

.option-icon.approve {
  background-color: var(--el-color-success-light-8);
  color: var(--el-color-success);
}

.option-icon.reject {
  background-color: var(--el-color-danger-light-8);
  color: var(--el-color-danger);
}

.option-content {
  flex: 1;
  min-width: 0;
  padding-right: 28px;
}

.option-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 4px;
}

.option-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.option-check {
  position: absolute;
  top: 16px;
  right: 16px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background-color: var(--el-color-primary);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  opacity: 0;
  transform: scale(0.8);
  transition: all 0.3s ease;
}

.approval-option.active .option-check {
  opacity: 1;
  transform: scale(1);
}

/* 审批意见区域 */
.approval-comment-section {
  padding: 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.comment-input-wrapper {
  margin-top: 12px;
}

.comment-textarea :deep(.el-textarea__inner) {
  border-radius: 8px;
  border: 1px solid var(--el-border-color);
  padding: 12px;
  font-size: 14px;
  resize: vertical;
  transition: all 0.3s ease;
}

.comment-textarea :deep(.el-textarea__inner:focus) {
  border-color: var(--el-color-primary);
  box-shadow: 0 0 0 2px var(--el-color-primary-light-8);
}

.quick-comments {
  margin-top: 16px;
  padding: 12px;
  background-color: var(--el-fill-color-light);
  border-radius: 8px;
}

.quick-comment-title {
  font-size: 13px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
  font-weight: 500;
}

.quick-comment-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.quick-tag {
  cursor: pointer;
  transition: all 0.2s ease;
  border: 1px solid transparent;
}

.quick-tag:hover {
  background-color: var(--el-color-primary-light-8);
  border-color: var(--el-color-primary);
  color: var(--el-color-primary);
}

/* 底部操作区域 */
.approval-footer {
  padding: 20px 24px;
  background-color: var(--el-fill-color-light);
  border-radius: 0 0 12px 12px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.footer-info {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.info-icon {
  color: var(--el-color-warning);
  font-size: 14px;
}

.footer-actions {
  display: flex;
  gap: 12px;
}

.footer-actions .el-button {
  min-width: 100px;
  border-radius: 8px;
  font-weight: 500;
}

.footer-actions .el-button--primary {
  background: linear-gradient(135deg, var(--el-color-primary), var(--el-color-primary-dark-2));
  border: none;
  box-shadow: 0 4px 12px rgba(var(--el-color-primary-rgb), 0.3);
}

.footer-actions .el-button--primary:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(var(--el-color-primary-rgb), 0.4);
}

.footer-actions .el-button--danger {
  background: linear-gradient(135deg, var(--el-color-danger), var(--el-color-danger-dark-2));
  border: none;
  box-shadow: 0 4px 12px rgba(var(--el-color-danger-rgb), 0.3);
}

.footer-actions .el-button--danger:hover {
  transform: translateY(-2px);
  box-shadow: 0 6px 16px rgba(var(--el-color-danger-rgb), 0.4);
}

/* 对比度修复：禁用态按钮不再使用渐变底 + 白字，避免「白字看不清」 */
.footer-actions .el-button--primary.is-disabled,
.footer-actions .el-button--primary.is-disabled:hover,
.footer-actions .el-button--danger.is-disabled,
.footer-actions .el-button--danger.is-disabled:hover {
  background: var(--el-fill-color);
  border: 1px solid var(--el-border-color);
  color: var(--el-text-color-placeholder) !important;
  opacity: 1;
  transform: none;
  box-shadow: none;
}

.footer-actions .el-button--primary.is-disabled :deep(.el-icon),
.footer-actions .el-button--primary.is-disabled :deep(span),
.footer-actions .el-button--danger.is-disabled :deep(.el-icon),
.footer-actions .el-button--danger.is-disabled :deep(span) {
  color: var(--el-text-color-placeholder) !important;
}

.footer-actions .el-button:not(.el-button--primary):not(.el-button--danger) {
  background-color: #fff;
  border: 1px solid var(--el-border-color);
  color: var(--el-text-color-primary) !important;
}

.approval-option .option-check,
.approval-option .option-check :deep(.el-icon) {
  color: #fff !important;
}

.order-status-badge .el-tag.el-tag--dark {
  color: #fff !important;
}

.quick-tag.el-tag {
  color: var(--el-text-color-regular) !important;
  background-color: #fff;
  border-color: var(--el-border-color);
}

.quick-tag.el-tag:hover {
  color: var(--el-color-primary) !important;
  border-color: var(--el-color-primary);
  background-color: var(--el-color-primary-light-9);
}

/* 响应式调整 */
@media (max-width: 1200px) {
  .filter-form.adaptive :deep(.el-form-item) {
    flex-basis: 200px;
  }
}

@media (max-width: 992px) {
  .filter-form.adaptive {
    gap: 12px;
  }

  .filter-form.adaptive :deep(.el-form-item) {
    flex-basis: calc(50% - 6px);
  }

  .filter-form.adaptive :deep(.el-form-item.form-actions) {
    width: 100%;
  }
}

@media (max-width: 768px) {
  .filter-form.adaptive :deep(.el-form-item) {
    flex-basis: 100%;
  }

  .approval-header-card {
    margin: 16px;
    padding: 16px;
  }

  .order-detail-grid {
    grid-template-columns: 1fr;
  }

  .approval-action-section,
  .approval-comment-section {
    padding: 16px;
  }

  .approval-option {
    padding: 12px;
  }

  .option-icon {
    width: 36px;
    height: 36px;
    margin-right: 12px;
  }

  .approval-footer {
    flex-direction: column;
    gap: 16px;
    align-items: stretch;
  }

  .footer-actions {
    width: 100%;
    justify-content: stretch;
  }

  .footer-actions .el-button {
    flex: 1;
  }
}
</style>
<!--
  售后详情弹窗布局：Element Plus 的 el-dialog 内容经 teleport 渲染，
  元素上不会带组件的 scoped 属性，scoped 样式无法命中，故此处使用全局样式。
  类名 after-sale-detail-dialog 仅本页使用，不影响其他页面。
-->
<style>
.after-sale-detail-dialog {
  display: flex;
  flex-direction: column;
  /* 90vh + top 5vh，留出底部余量，避免整个遮罩层出现滚动条 */
  height: 90vh;
  max-height: 90vh;
}

.after-sale-detail-dialog .el-dialog__header {
  flex: 0 0 auto;
  padding: 20px 24px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  margin: 0;
}

.after-sale-detail-dialog .el-dialog__body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 24px;
  /* 由左右两栏各自滚动，弹窗本体不出现滚动条 */
  display: flex;
  overflow: hidden;
}

.after-sale-detail-dialog .el-dialog__footer {
  flex: 0 0 auto;
  padding: 16px 24px;
  border-top: 1px solid var(--el-border-color-lighter);
}

/* 弹窗两栏：左侧详情与时间线，右侧等高的客服备注列 */
.after-sale-detail-dialog .detail-container {
  display: flex;
  align-items: stretch;
  gap: 20px;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
}

.after-sale-detail-dialog .detail-main {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  overflow-y: auto;
  padding-right: 4px;
}

.after-sale-detail-dialog .detail-customer-remark {
  flex: 0 0 280px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--el-border-color-lighter);
  padding-left: 20px;
}

.after-sale-detail-dialog .detail-customer-remark__title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

/* 客服备注只展示最新一条，点击进入编辑；内容超长时在列内滚动 */
.after-sale-detail-dialog .detail-customer-remark__content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background-color: var(--el-fill-color-lighter);
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  word-break: break-word;
}

.after-sale-detail-dialog .detail-customer-remark__content:hover {
  border-color: var(--el-color-primary-light-5);
  background-color: var(--el-color-primary-light-9);
}

.after-sale-detail-dialog .detail-customer-remark__content.is-empty {
  color: var(--el-text-color-placeholder);
  font-style: italic;
}

.after-sale-detail-dialog .detail-customer-remark__edit {
  margin-top: 12px;
}

.after-sale-detail-dialog .detail-customer-remark__edit .el-textarea__inner {
  font-size: 13px;
  line-height: 1.6;
}

.after-sale-detail-dialog .detail-customer-remark__tip {
  margin-top: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: right;
}

/* 窄屏：客服备注列改为上下堆叠 */
@media (max-width: 992px) {
  .after-sale-detail-dialog .detail-container {
    flex-direction: column;
  }

  .after-sale-detail-dialog .detail-customer-remark {
    flex: 0 0 auto;
    max-height: 320px;
    border-left: none;
    padding-left: 0;
    border-top: 1px solid var(--el-border-color-lighter);
    padding-top: 16px;
  }
}

/* 窄屏：弹窗高度自适应，避免被固定高度挤压 */
@media (max-width: 992px) {
  .after-sale-detail-dialog {
    height: 92vh;
    max-height: 92vh;
  }
}
</style>
