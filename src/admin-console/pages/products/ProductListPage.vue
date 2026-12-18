<template>
  <AdminPageShell>
    <!-- 筛选卡片 -->
    <AdminFilterCard>
      <div class="filter-wrapper">
        <div class="filter-status">
          <span class="filter-label">状态：</span>
          <el-select v-model="query.saleStatus" clearable placeholder="全部状态" class="status-select">
            <el-option v-for="item in statusOptions" :key="item.value" :label="item.label" :value="item.value" />
          </el-select>
        </div>
        <div class="filter-search">
          <el-form :inline="true" class="search-form">
            <el-form-item label="标题">
              <el-input v-model="query.name" placeholder="搜索标题" clearable />
            </el-form-item>
            <el-form-item label="SKU">
              <el-input v-model="query.sku" placeholder="搜索 SKU" clearable />
            </el-form-item>
            <el-form-item label="分类">
              <el-select
                  v-model="query.cateId"
                  clearable
                  filterable
                  placeholder="请选择分类"
                  style="width: 160px;"
              >
                <el-option
                    v-for="item in categoryOptions"
                    :key="item.id"
                    :label="item.cateName"
                    :value="item.id"
                />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" @click="onSearch">搜索</el-button>
              <el-button @click="onReset">重置</el-button>
            </el-form-item>
          </el-form>
        </div>
      </div>
    </AdminFilterCard>

    <!-- 分类选择对话框（新增/编辑时使用） -->
    <el-dialog
        v-model="categoryTreeVisible"
        title="选择分类"
        width="400px"
        :close-on-click-modal="false"
        class="category-selector-dialog"
    >
      <div class="category-search-box">
        <el-input
            v-model="categorySearchKeyword"
            placeholder="搜索分类"
            clearable
            @input="searchCategory"
            prefix-icon="Search"
        />
      </div>
      <el-tree
          :data="filteredCategoryTreeData"
          :props="{ label: 'cateName', children: 'childrenList' }"
          node-key="id"
          highlight-current
          default-expand-all
          :expand-on-click-node="false"
          @node-click="handleNodeClick"
          class="category-tree"
      >
        <template #default="{ data }">
          <span class="custom-tree-node">
            <span>{{ data.cateName }}</span>
          </span>
        </template>
      </el-tree>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="closeCategorySelector">取消</el-button>
          <el-button type="primary" @click="confirmCategorySelection">确定</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 表格卡片 -->
    <AdminTableCard
        :total="serverTotal"
        :current-page="serverPageNum"
        :page-size="serverPageSize"
        @page-change="onServerPageChange"
        @page-size-change="onServerSizeChange"
    >
      <!-- 操作栏 -->
      <AdminActionBar>
        <template #left>
          <el-button type="primary" @click="openAddDialog">
            <el-icon><Plus /></el-icon>新增商品
          </el-button>
          <el-button @click="syncStock">
            <el-icon><Refresh /></el-icon>同步库存
          </el-button>
          <el-button :disabled="selectedRows.length === 0" @click="batchUpdateStatus(1)">
            批量上架
          </el-button>
          <el-button :disabled="selectedRows.length === 0" @click="batchUpdateStatus(0)">
            批量下架
          </el-button>
        </template>
        <template #right>
          <span class="selection-tip">已选 {{ selectedRows.length }} 项</span>
          <el-button @click="openImageImportDialog">
            <el-icon><Upload /></el-icon>导入图片
          </el-button>
          <el-button @click="openImportDialog">
            <el-icon><Upload /></el-icon>导入
          </el-button>
          <el-button :disabled="rows.length === 0" @click="executeExport">
            <el-icon><Download /></el-icon>导出
          </el-button>
          <el-button :disabled="rows.length === 0" @click="openCustomExportDialog">
            <el-icon><Download /></el-icon>自定义导出
          </el-button>
          <el-button @click="openBatchUpdateDialog">
            <el-icon><Upload /></el-icon>批量更新
          </el-button>
        </template>
      </AdminActionBar>

      <!-- 数据表格 -->
      <el-table
          :data="filteredList"
          class="product-list-table"
          style="width: 100%"
          max-height="520"
          @selection-change="onSelectionChange"
          row-key="id"
      >
        <el-table-column type="selection" width="48" />
        <!-- 商品图片列：添加 preview-teleported 确保预览层独立，不干扰其他字段 -->
        <el-table-column label="商品图片" width="90">
          <template #default="{ row }">
            <el-image
                :src="row.imageUrl || row.image"
                :preview-src-list="[row.imageUrl || row.image]"
                fit="cover"
                class="product-image"
                preview-teleported
            >
              <template #placeholder>
                <div class="image-placeholder">暂无</div>
              </template>
            </el-image>
          </template>
        </el-table-column>
<!--        <el-table-column label="父SKU" min-width="220">-->
<!--          <template #default="{ row }">-->
<!--            {{ row.parentSku || '&#45;&#45;' }}-->
<!--          </template>-->
<!--        </el-table-column>-->
        <el-table-column label="SKU"  min-width="220">
          <template #default="{ row }">
            <div v-if="row.sku" class="sku-cell">
              <span>{{ row.sku }}</span>
              <el-tooltip content="复制SKU" placement="top">
                <el-icon class="sku-copy-icon" @click.stop="handleCopySku(row.sku)"><CopyDocument /></el-icon>
              </el-tooltip>
            </div>
            <span v-else>--</span>
          </template>
        </el-table-column>
        <el-table-column label="标题 / 信息" min-width="380" >
          <template #default="{ row }">
            <div class="product-info">
              <div class="product-info__title product-info__title--link" @click="openProductPreview(row)">{{ row.name || row.title }}</div>
              <div class="product-info__sub">{{ row.subTitle || row.subtitle }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="分类" min-width="160" >
          <template #default="{ row }">
            {{ row.cateName || '--' }}
          </template>
        </el-table-column>
        <el-table-column prop="site" label="站点" >
          <template #default="{ row }">
            {{ row.site || '--' }}
          </template>
        </el-table-column>
        <el-table-column prop="price" label="价格" min-width="100">
          <template #default="{ row }">
            {{ (row.currency ? displayCurrency(row.currency) : '') + (row.minPrice ? (row.minPrice + (row.minPrice < row.maxPrice ? ' ~ ' + row.maxPrice : '')) : (row.price || '--')) }}
          </template>
        </el-table-column>
        <el-table-column prop="totalStock" label="库存" width="100">
          <template #default="{ row }">
            {{ row.totalStock ?? row.stock ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <AdminStatusTag :text="getStatusText(row)" />
          </template>
        </el-table-column>
        <el-table-column label="物流模板" width="120">
          <template #default="{ row }">
            {{row.logiCode || '--'}}
          </template>
        </el-table-column>
        <!-- 操作人 -->
        <el-table-column label="操作人" width="100">
          <template #default="{ row }">
            {{ row.operator || '--' }}
          </template>
        </el-table-column>
        <!-- 操作时间 -->
        <el-table-column label="操作时间"  min-width="180">
          <template #default="{ row }">
            {{ row.updateTime || '--' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template #default="{ row }">
            <AdminTableActions>
              <AdminActionButton
                  :disabled="isProductOnSale(row)"
                  @click="openEditDialog(row)"
              >
                编辑
              </AdminActionButton>

              <AdminActionButton
                  variant="danger"
                  :disabled="isProductOnSale(row)"
                  @click="handleDelete(row)"
              >
                删除
              </AdminActionButton>
            </AdminTableActions>
          </template>
        </el-table-column>
      </el-table>
    </AdminTableCard>

    <!-- 新增/编辑商品对话框 -->
    <el-dialog
        v-model="addDialogVisible"
        :title="dialogMode === 'add' ? '新增商品' : '编辑商品'"
        width="1100px"
        :close-on-click-modal="false"
        class="product-dialog"
        :before-close="handleProductDialogBeforeClose"
        @close="onDialogClose"
        @open="handleDialogOpen"
    >
      <el-form
          ref="addFormRef"
          :model="addForm"
          label-width="108px"
          :rules="addFormRules"
          class="product-form"
      >
        <el-form-item label="商品标题" prop="name">
          <el-input v-model="addForm.name" placeholder="请输入商品标题" maxlength="200" show-word-limit />
        </el-form-item>
        <!-- 商品上传副标题注释-->
<!--        <el-form-item label="副标题" prop="subTitle">-->
<!--          <el-input v-model="addForm.subTitle" placeholder="请输入商品副标题" maxlength="200" show-word-limit />-->
<!--        </el-form-item>-->

        <div
            v-for="(variant, index) in addForm.variants"
            :key="index"
        >
          <el-row :gutter="12" class="compact-form-row">
            <el-col :span="8">
              <el-form-item label="状态" prop="saleStatus">
                <el-select v-model="addForm.saleStatus" placeholder="请选择状态">
                  <el-option label="在售" :value="1" />
                  <el-option label="已下架" :value="0" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="分类" prop="cateName">
                <el-input
                    v-model="addForm.cateName"
                    placeholder="点击选择分类"
                    clearable
                    readonly
                    @click="openCategorySelector"
                >
                  <template #suffix>
                    <el-icon><ArrowDown /></el-icon>
                  </template>
                </el-input>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item
                  label="SKU"
                  :prop="`variants.${index}.variantSku`"
                  :rules="[{ required: true, message: '请输入SKU', trigger: 'blur' }]"
              >
                <el-input :disabled="!!addForm.id" v-model="variant.variantSku" placeholder="请输入SKU" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="12" class="compact-form-row">
            <el-col :span="8">
              <el-form-item
                  label="UPC/EAN"
                  prop="upc"
              >
                <el-input v-model="addForm.upc" placeholder="请输入UPC/EAN" maxlength="32" clearable />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item
                  label="价格"
                  :prop="`variants.${index}.price`"
                  :rules="[
                    { required: true, message: '请输入价格', trigger: 'blur' },
                    { type: 'number', message: '请输入有效的价格', trigger: 'blur' }
                  ]"
              >
                <el-input-number v-model="variant.price" :min="0" :precision="2" controls-position="right" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item
                  label="库存"
                  class="form-item-half"
                  :prop="`variants.${index}.stockQuantity`"
                  :rules="variantStockRules"
              >
                <el-input-number v-model="variant.stockQuantity" :min="0" controls-position="right" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="12" class="compact-form-row">
            <el-col :span="8">
              <el-form-item
                  label="重量(kg)"
                  :prop="`variants.${index}.grossWeight`"
                  :rules="variantWeightRules"
              >
                <el-input-number v-model="variant.grossWeight" :min="0" :precision="2" placeholder="重量" controls-position="right" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="国家站点" prop="site">
                <el-select
                    v-model="addForm.site"
                    filterable
                    allow-create
                    default-first-option
                    clearable
                    placeholder="请选择国家站点"
                >
                  <el-option
                      v-for="item in SITE_OPTIONS"
                      :key="item.value"
                      :label="item.label"
                      :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="运费模版" prop="logiCode">
                <el-select
                    v-model="addForm.logiCode"
                    filterable
                    clearable
                    placeholder="请选择运费模版"
                >
                  <el-option
                      v-for="item in logiOptions"
                      :key="item.logiCode"
                      :label="item.logiName + ' (' + item.logiCode + ')'"
                      :value="item.logiCode"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="12" class="compact-form-row">
            <el-col :span="8">
              <el-form-item label="质保期（年）">
                <el-input-number v-model="addForm.warranty" :min="0" controls-position="right" />
              </el-form-item>
            </el-col>
            <el-col :span="8">
              <el-form-item label="品牌">
                <el-input v-model="addForm.brand" placeholder="请输入品牌" maxlength="100" clearable />
              </el-form-item>
            </el-col>
          </el-row>
          <el-row :gutter="12" class="compact-form-row">
            <el-col :span="24">
              <el-form-item
                  label="尺寸(cm)"
                  class="dimensions-item"
                  :prop="`variants.${index}`"
                  :rules="variantDimensionsRules"
              >
                <div class="dimensions-inline">
                  <el-input-number v-model="variant.length" :min="0" placeholder="长" controls-position="right" />
                  <span class="dimension-separator">×</span>
                  <el-input-number v-model="variant.width" :min="0" placeholder="宽" controls-position="right" />
                  <span class="dimension-separator">×</span>
                  <el-input-number v-model="variant.height" :min="0" placeholder="高" controls-position="right" />
                </div>
              </el-form-item>
            </el-col>
          </el-row>
        </div>




        <el-tabs v-model="addFormActiveTab" class="product-form-tabs">
          <el-tab-pane label="商品图片" name="variants">
            <el-form-item label="商品图片" prop="imageUrl">
              <div class="image-upload-wrapper-vertical">
                <div
                    class="product-image-uploader"
                    :class="{ 'is-file-dragover': productImageFileDragOver }"
                    @dragenter="onProductImageFileDragEnter"
                    @dragover="onProductImageFileDragOver"
                    @dragleave="onProductImageFileDragLeave"
                    @drop="onProductImageFileDrop"
                >
                  <div class="product-image-list">
                  <div
                      v-for="(item, index) in productImages"
                      :key="item.uid"
                      class="product-image-item"
                      :data-uid="item.uid"
                  >
                    <div class="sub-image-item">
                      <img :src="item.previewUrl" alt="商品图片" draggable="false" />
                      <span v-if="index === 0" class="main-image-badge">主图</span>
                      <span v-if="!item.remoteUrl" class="pending-image-badge">待上传</span>
                      <div class="image-actions">
                        <el-icon class="image-action-btn" @click.stop="previewImage(item.previewUrl)"><ZoomIn /></el-icon>
                        <el-icon class="image-action-btn" @click.stop="removeProductImage(item.uid)"><Delete /></el-icon>
                      </div>
                      <div class="drag-handle" title="拖拽调整顺序">
                        <el-icon><Rank /></el-icon>
                      </div>
                    </div>
                  </div>
                  <el-upload
                      v-show="productImages.length < PRODUCT_IMAGE_MAX"
                      action="#"
                      :auto-upload="false"
                      :show-file-list="false"
                      :http-request="skipImmediateUpload"
                      accept=".jpg,.jpeg,.png,image/jpeg,image/png"
                      multiple
                      list-type="picture-card"
                      class="product-image-picker"
                      :on-change="handleProductImageChange"
                  >
                    <el-icon><Plus /></el-icon>
                    <div class="upload-text">选择图片</div>
                  </el-upload>
                  <div v-show="productImageFileDragOver" class="product-image-drop-mask">松开以上传图片</div>
                  </div>
                </div>
                <div class="upload-hint-text-vertical">
                  第一张为主图，其余为副图，最多 {{ PRODUCT_IMAGE_MAX }} 张（1 张主图 + {{ PRODUCT_IMAGE_SUB_MAX }} 张副图）。可点击选择，或将本地图片拖拽到此处上传；选择后仅本地预览，点击「确定」后图片文件与 SKU 数据通过同一接口提交。拖动已上传图片时，该图片插入目标位置，其余图片保持原有相对顺序并依次让位（例如把第 11 张拖成首图，它成为主图，原来的第 1 至第 10 张依次后移一格）。比例 1:1（建议尺寸：1000x1000px），支持 JPG、PNG，每张不超过 10MB
                </div>
              </div>
            </el-form-item>


<!--             批量上传图片结束               -->


            <div class="product-form-tabs__header" style="display: none">
              <div class="header-content">
                <p class="product-form-tabs__hint" style="display: none" >颜色、材质与 SKU / 价格 / 库存等组合为一条变体</p>
                <el-button
                    type="primary"
                    :icon="Plus"
                    size="small"
                    style="margin-bottom: 10px"
                    @click="addVariantRow"
                >
                  添加SKU变体
                </el-button>
              </div >
            </div>
            <div
                v-for="(variant, index) in addForm.variants"
                :key="index"
                class="variant-block"
                style="display: none"
            >
              <!-- 变体头部：显示序号 + 删除按钮 -->
              <div style="display: none">
                <span class="variant-block__label" style="display: none">变体 {{ index + 1 }}</span>
                <el-button
                    type="danger"
                    link
                    :disabled="addForm.variants.length <= 1"
                    @click="removeVariantRow(index)"
                    style=" display: inline-block; font-size: 16px; font-weight: bold; margin-left: 5px;"
                >
                  <el-icon><Delete /></el-icon>
                </el-button>
              </div>

              <!-- 商品属性选择组件 -->
              <div class="product-attribute-selector-wrapper" style="display: none">
                <div class="product-attribute-selector-inline">
                  <el-form inline class="attribute-form">
                    <el-form-item label="属性类型">
                      <el-autocomplete
                          v-model="attributeType"
                          :fetch-suggestions="queryAttributeTypeSuggestions"
                          placeholder="输入或选择属性类型"
                          :trigger-on-focus="true"
                          clearable
                          @select="handleAttributeTypeSelect"
                          @blur="saveAttributeType"
                          style="width: 100px;"
                      >
                        <template #default="{ item }">
                          <div class="attribute-suggestion">
                            <span class="attribute-name">{{ item.attrName }}</span>
                          </div>
                        </template>
                      </el-autocomplete>
                    </el-form-item>

                    <el-form-item label="属性值">
                      <el-autocomplete
                          v-model="attributeValue"
                          :fetch-suggestions="queryAttributeValueSuggestions"
                          placeholder="输入属性值"
                          :trigger-on-focus="true"
                          clearable
                          @select="handleAttributeValueSelect"
                          @blur="saveAttributeValue"
                          :disabled="!attributeType"
                          style="width: 100px;"
                      >
                        <template #default="{ item }">
                          <div class="attribute-suggestion">
                            <span class="attribute-name">{{ item.attrValue }}</span>
                          </div>
                        </template>
                      </el-autocomplete>
                    </el-form-item>

                    <el-form-item>
                      <el-button
                          type="primary"
                          :icon="Plus"
                          size="small"
                          :disabled="!attributeType || !attributeValue"
                          @click="addAttributePair(variant)"
                      >
                        添加
                      </el-button>
                    </el-form-item>
                  </el-form>

                  <!-- 已选择的属性对列表 -->
                  <div class="selected-attributes-pairs" v-if="variant.skuAttrValues" >
                    <el-tag
                        v-for="(attr, idx) in variant.skuAttrValues"
                        :key="idx"
                        closable
                        @close="removeAttributePair(variant.skuAttrValues, idx)"
                        style="margin-right: 8px; margin-bottom: 8px;"
                    >
                      {{ attr.attrName }}: {{ attr.attrValue }}
                    </el-tag>
                  </div>
                </div>
              </div>

              <div class="form-row" style="display: none">
                <el-form-item
                    label="SKU"
                    class="form-item-half"
                    :prop="`variants.${index}.variantSku`"
                    :rules="[{ required: true, message: '请输入SKU', trigger: 'blur' }]"
                >
                  <el-input v-model="variant.variantSku" placeholder="请输入SKU" />
                </el-form-item>
                <el-form-item
                    label="价格"
                    class="form-item-half"
                    :prop="`variants.${index}.price`"
                    :rules="[
                    { required: true, message: '请输入价格', trigger: 'blur' },
                    { type: 'number', message: '请输入有效的价格', trigger: 'blur' }
                  ]"
                >
                  <el-input-number v-model="variant.price" :min="0" :precision="2" controls-position="right" />
                </el-form-item>
              </div>
              <div class="form-row" style="display: none">
                <el-form-item
                    label="库存"
                    class="form-item-half"
                    :prop="`variants.${index}.stockQuantity`"
                    :rules="variantStockRules"
                >
                  <el-input-number v-model="variant.stockQuantity" :min="0" controls-position="right" />
                </el-form-item>
                <el-form-item label="排序" class="form-item-half">
                  <el-input-number v-model="variant.sortIndex" :min="0" controls-position="right" />
                </el-form-item>
              </div>


            </div>
          </el-tab-pane>

          <el-tab-pane label="详情描述" name="description">
            <el-form-item
                class="desc-editor-item"
                prop="detail.skuDesc"
                label-width="0"
                :rules="[{ required: true, message: '请输入产品描述', trigger: 'blur' }]"
            >
              <AdminRichTextField
                  v-model="addForm.detail.skuDesc"
                  placeholder="录入产品卖点、功能介绍、包装清单等描述内容"
                  required
              />
            </el-form-item>
          </el-tab-pane>

          <el-tab-pane label="技术规格" name="specs">
            <el-form-item
                class="spec-editor-item"
                label="技术规格"
            >
              <el-input
                  v-model="addForm.detail.techSpecs"
                  type="textarea"
                  :rows="16"
                  placeholder="录入技术参数，建议每行一条，格式：参数名：参数值"
              />
            </el-form-item>
          </el-tab-pane>
        </el-tabs>
      </el-form>
      <template #footer>
        <span class="dialog-footer">
          <el-button :disabled="submitLoading" @click="addDialogVisible = false">取消</el-button>
          <el-button type="primary" :loading="submitLoading" @click="submitProduct">确定</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 图片预览对话框 -->
    <el-dialog
        v-model="previewDialogVisible"
        title="图片预览"
        width="600px"
        :close-on-click-modal="true"
        destroy-on-close
    >
      <div style="text-align: center;">
        <img :src="previewImageUrl" style="max-width: 100%; max-height: 80vh;" alt="预览" />
      </div>
    </el-dialog>

    <!-- 导入对话框 -->
    <el-dialog v-model="importDialogVisible" title="导入商品" width="480px" class="import-dialog">
      <div class="import-content">
        <div class="import-tips">
          <p>请上传CSV格式的商品数据文件（支持多变体，请使用导出的模板）。</p>
          <p>CSV应包含：标题、副标题、主图URL、状态、分类、币种、变体列表(JSON)等列。</p>
          <p><strong>推荐先下载模板，按模板格式填写。</strong></p>
        </div>
        <div class="upload-dropzone">
          <el-upload
              :key="importUploadKey"
              action="#"
              :auto-upload="false"
              :on-change="handleImportFileChange"
              :show-file-list="false"
              accept=".csv"
              :limit="1"
              :multiple="false"
              drag
              class="dropzone-upload"
          >
            <div class="dropzone-content">
              <el-icon class="dropzone-icon"><Upload /></el-icon>
              <div class="dropzone-text">
                <em>点击上传</em> 或将文件拖拽到此区域
              </div>
              <div class="dropzone-tip">只能上传CSV文件，且不超过10MB</div>
            </div>
          </el-upload>
        </div>
        <div v-if="importFile" class="file-info">
          <div class="file-info__icon">
            <el-icon><Document /></el-icon>
          </div>
          <div class="file-info__content">
            <div class="file-info__name">{{ importFile.name }}</div>
            <div class="file-info__size">{{ (importFile.size / 1024).toFixed(2) }} KB</div>
          </div>
          <div class="file-info__action">
            <el-button type="danger" link @click="importFile = undefined">删除</el-button>
          </div>
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="downloadImportTemplate">下载模板</el-button>
          <el-button @click="importDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="executeImport" :loading="importLoading">开始导入</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 导入SKU图片对话框 -->
    <el-dialog v-model="imageImportDialogVisible" title="导入SKU图片" width="480px" class="import-dialog">
      <div class="import-content">
        <div class="import-tips">
          <p>请上传Excel格式的图片数据文件（.xlsx）。</p>
          <p>表格需包含：SKU、图片地址列（主图/副图地址）。</p>
          <p><strong>推荐先下载模板，按模板格式填写。</strong></p>
        </div>
        <div class="upload-dropzone">
          <el-upload
              :key="imageImportUploadKey"
              action="#"
              :auto-upload="false"
              :on-change="handleImageImportFileChange"
              :show-file-list="false"
              accept=".xlsx"
              :limit="1"
              :multiple="false"
              drag
              class="dropzone-upload"
          >
            <div class="dropzone-content">
              <el-icon class="dropzone-icon"><Upload /></el-icon>
              <div class="dropzone-text">
                <em>点击上传</em> 或将文件拖拽到此区域
              </div>
              <div class="dropzone-tip">只能上传Excel文件，且不超过10MB</div>
            </div>
          </el-upload>
        </div>
        <div v-if="imageImportFile" class="file-info">
          <div class="file-info__icon">
            <el-icon><Document /></el-icon>
          </div>
          <div class="file-info__content">
            <div class="file-info__name">{{ imageImportFile.name }}</div>
            <div class="file-info__size">{{ (imageImportFile.size / 1024).toFixed(2) }} KB</div>
          </div>
          <div class="file-info__action">
            <el-button type="danger" link @click="imageImportFile = undefined">删除</el-button>
          </div>
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="downloadImageImportTemplate">下载模板</el-button>
          <el-button @click="imageImportDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="executeImageImport" :loading="imageImportLoading">开始导入</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 自定义导出对话框 -->
    <el-dialog v-model="customExportDialogVisible" title="自定义导出" width="560px" class="import-dialog custom-export-dialog">
      <div class="import-content">
        <div class="import-tips">
          <p>勾选需要导出的字段，字段与导入模板保持一致，默认全选。</p>
          <p>导出范围：{{ selectedRows.length > 0 ? `已选中的 ${selectedRows.length} 项商品` : '当前筛选结果的全部商品' }}。</p>
        </div>
        <div class="export-field-header">
          <el-checkbox
              :model-value="isAllExportFieldsChecked"
              :indeterminate="isExportFieldsIndeterminate"
              @change="toggleAllExportFields"
          >
            全选
          </el-checkbox>
          <span class="export-field-count">已选 {{ customExportFields.length }} / {{ productExportFields.length }} 个字段</span>
        </div>
        <el-checkbox-group v-model="customExportFields" class="export-field-group">
          <el-checkbox
              v-for="field in productExportFields"
              :key="field.key"
              :value="field.key"
          >
            {{ field.label }}
          </el-checkbox>
        </el-checkbox-group>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="customExportDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="executeCustomExport" :loading="customExportLoading">导出</el-button>
        </span>
      </template>
    </el-dialog>

    <!-- 批量更新对话框 -->
    <el-dialog v-model="batchUpdateDialogVisible" title="批量更新" width="480px" class="import-dialog">
      <div class="import-content">
        <div class="import-tips">
          <p>请上传通过「自定义导出」得到的CSV文件，保存后回填需要修改的列即可。</p>
          <p>系统按SKU匹配商品并批量更新，列顺序需与导出文件保持一致。</p>
          <p><strong>校验不通过的记录会自动导出为CSV文件，修正后可再次上传。</strong></p>
        </div>
        <div class="upload-dropzone">
          <el-upload
              :key="batchUpdateUploadKey"
              action="#"
              :auto-upload="false"
              :on-change="handleBatchUpdateFileChange"
              :show-file-list="false"
              accept=".csv"
              :limit="1"
              :multiple="false"
              drag
              class="dropzone-upload"
          >
            <div class="dropzone-content">
              <el-icon class="dropzone-icon"><Upload /></el-icon>
              <div class="dropzone-text">
                <em>点击上传</em> 或将文件拖拽到此区域
              </div>
              <div class="dropzone-tip">只能上传CSV文件，且不超过10MB</div>
            </div>
          </el-upload>
        </div>
        <div v-if="batchUpdateFile" class="file-info">
          <div class="file-info__icon">
            <el-icon><Document /></el-icon>
          </div>
          <div class="file-info__content">
            <div class="file-info__name">{{ batchUpdateFile.name }}</div>
            <div class="file-info__size">{{ (batchUpdateFile.size / 1024).toFixed(2) }} KB</div>
          </div>
          <div class="file-info__action">
            <el-button type="danger" link @click="batchUpdateFile = undefined">删除</el-button>
          </div>
        </div>
      </div>
      <template #footer>
        <span class="dialog-footer">
          <el-button @click="batchUpdateDialogVisible = false">取消</el-button>
          <el-button type="primary" @click="executeBatchUpdate" :loading="batchUpdateLoading">开始更新</el-button>
        </span>
      </template>
    </el-dialog>
  </AdminPageShell>
</template>

<script setup lang="ts">

import { computed, ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter } from 'vue-router'
import { Download, Plus, Refresh, Upload, Document, Picture, Delete, ArrowDown, Box, QuestionFilled, ZoomIn, Rank, CopyDocument } from '@element-plus/icons-vue'
import {ElMessage, ElMessageBox, ElForm, ElLoading, type UploadFile, type UploadRequestOptions} from 'element-plus'
import AdminPageShell from '@/admin-console/components/AdminPageShell.vue'
import AdminFilterCard from '@/admin-console/components/AdminFilterCard.vue'
import AdminActionButton from '@/admin-console/components/AdminActionButton.vue'
import AdminTableActions from '@/admin-console/components/AdminTableActions.vue'
import AdminTableCard from '@/admin-console/components/AdminTableCard.vue'
import AdminActionBar from '@/admin-console/components/AdminActionBar.vue'
import AdminStatusTag from '@/admin-console/components/AdminStatusTag.vue'
import AdminRichTextField from '@/admin-console/components/AdminRichTextField.vue'
import { useAdminPagination } from '@/admin-console/composables/useAdminPagination'
import {
  addAttrAndValue,
  addProduct, batchUpdateSaleStatus, deleteProduct, getProductByMid,
  queryAttr,
  queryLogiList,
  queryProduct,
  type LogiTemplate,
  type Sku,
  type SkuAttr,
  type SkuAttrValue,
  type SkuDetail,
  type SkuVariant
} from '@/admin-console/api/product.ts'
import {categoryList, exportSkuCsv, importSkuCsv, importSkuImageExcel, updateSkuByBatch, type SkuCategory} from '@/admin-console/api/skuCategory.ts'
import { downloadTemplate } from '@/api/downloadTemplate'
import { PRODUCT_EXPORT_FIELDS, PRODUCT_EXPORT_FIELD_KEYS } from '@/admin-console/config/productExportFields'
import { copyToClipboard } from '@/utils/clipboard'
import { displayCurrency } from '@/utils/currencyDisplay'
import { ADMIN_TOKEN_KEY, DS_M_TOKEN_ID, DS_TOKEN_ID, TOKEN_KEY } from '@/constants/auth'
import { buildProductSeoPath, ensureSeoLinksReady } from '@/utils/seoLinks'
import {
  PRODUCT_IMAGE_MAX,
  PRODUCT_IMAGE_SUB_MAX,
  type ProductImageDraft,
  buildSkuImageSubmitPayload,
  createLocalProductImage,
  hydrateProductImages,
  moveListItem,
  revokeLocalProductImagePreviews,
  splitProductImageUrls,
} from '@/admin-console/utils/productImageDraft'
import { default as Sortable } from 'sortablejs'

// ==================== 类型定义 ====================
type ProductItem = Sku & {
  operator: string
  operationTime: string
  // 兼容旧字段
  title?: string
  subtitle?: string
  image?: string
  stock?: number
  price?: number
  status?: string
}






// ==================== 辅助函数 ====================
const getCurrentOperator = (): string => 'Admin'

const downloadImportTemplate = async () => {
  try {
    await downloadTemplate('upload_sku_temp.csv')
  } catch {
    ElMessage.error('模板下载失败')
  }
}

// 复制 SKU
const handleCopySku = async (sku: string) => {
  if (!sku) return
  try {
    await copyToClipboard(sku)
    ElMessage.success(`已复制：${sku}`)
  } catch {
    ElMessage.error('复制失败')
  }
}

const router = useRouter()

// 点击商品标题：先同步打开新窗口，再用管理员 token 打开商品详情。
// window.open 必须发生在 await 之前，否则浏览器会拦截弹窗。
async function openProductPreview(row: ProductItem) {
  const adminToken = localStorage.getItem(ADMIN_TOKEN_KEY)
  if (!adminToken) return ElMessage.warning('管理员登录已过期，请重新登录')
  const sku = (row.sku || '').trim() || String(row.mid ?? row.id ?? '').trim()
  if (!sku) return ElMessage.warning('该商品缺少 SKU，无法预览')
  const preview = window.open('', '_blank')
  if (!preview) return ElMessage.warning('浏览器拦截了新窗口，请允许弹窗后重试')
  localStorage.setItem(TOKEN_KEY, adminToken)
  // tokenx 请求头（ds_token_id）同步覆盖为管理员的 tokenId，保证 mallapi 校验一致
  const adminTokenId = localStorage.getItem(DS_M_TOKEN_ID)
  if (adminTokenId) localStorage.setItem(DS_TOKEN_ID, adminTokenId)
  let path = `/product/${encodeURIComponent(sku)}`
  try {
    await ensureSeoLinksReady()
    path = buildProductSeoPath({ sku: row.sku ?? null, name: row.name ?? row.title, id: row.id, mid: row.mid })
  } catch {
    // SEO 设置不可用时回退纯 sku 路径
  }
  preview.location.replace(router.resolve({ path, query: { adminPreview: '1' } }).href)
}




const getCurrentTime = (): string => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
}





// const fileToBase64 = (file: File): Promise<string> => {
//   return new Promise((resolve, reject) => {
//     const reader = new FileReader()
//     reader.onload = () => resolve(reader.result as string)
//     reader.onerror = reject
//     reader.readAsDataURL(file)
//   })
// }



const escapeCSVField = (field: any): string => {
  if (field === undefined || field === null) return ''
  let str = String(field)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    str = str.replace(/"/g, '""')
    return `"${str}"`
  }
  return str
}

// ==================== 数据 ====================
const skuList = ref<ProductItem[]>([])
const skuAttrList = ref<SkuAttr[]>([])
const categoryTreeData = ref<SkuCategory[]>([])
const filteredCategoryTreeData = ref<SkuCategory[]>([])
const categorySearchKeyword = ref('')
const categoryTreeVisible = ref(false)

// 分类选项（用于筛选下拉）
const categoryOptions = computed(() => {
  const leaves: SkuCategory[] = []
  const collectLeaves = (nodes: SkuCategory[]) => {
    for (const node of nodes) {
      if (!node.childrenList || node.childrenList.length === 0) {
        leaves.push(node)
      } else {
        collectLeaves(node.childrenList)
      }
    }
  }
  collectLeaves(categoryTreeData.value)
  return leaves
})

// ==================== 筛选与分页 ====================
const query = ref({
  name: '',
  sku: '',
  saleStatus: null as number | null,
  cateId: null as number | null,
  pageNum: 1,
  pageSize: 20
})

const statusOptions = [
  { label: '在售', value: 1 },
  { label: '已下架', value: 0 },
]

const SITE_OPTIONS = [
  { label: '澳大利亚', value: 'AU' },
  { label: '新西兰', value: 'NZ' },
  { label: '美国', value: 'US' },
  { label: '英国', value: 'UK' },
  { label: '加拿大', value: 'CA' },
]

const logiOptions = ref<LogiTemplate[]>([])

const selectedRows = ref<ProductItem[]>([])

const getStatusText = (row: ProductItem): string => {
  if (row.saleStatus === 1) return '在售'
  if (row.saleStatus === 0) return '已下架'
  return '--'
}

const isProductOnSale = (row: ProductItem): boolean => false

const filteredList = computed(() => {
  return skuList.value.filter(item => {
    const matchName = !query.value.name || (item.name || '').includes(query.value.name.trim())
    const matchStatus = query.value.saleStatus == null || item.saleStatus === query.value.saleStatus
    const matchCate = query.value.cateId == null || item.cateId === query.value.cateId
    return matchName && matchStatus && matchCate
  })
})

const pager = useAdminPagination(filteredList, { pageSize: 20 })
//   const displayList = computed(() => {
//   const start = (pager.pageNum.value - 1) * pager.pageSize.value
//   const end = start + pager.pageSize.value
//   return filteredList.value.slice(start, end)
// })
const rows = filteredList

const serverTotal = ref(0)
const serverPageNum = ref(1)
const serverPageSize = ref(20)

function onServerPageChange(page: number) {
  serverPageNum.value = page
  query.value.pageNum = page
  queryProductList()
}

function onServerSizeChange(size: number) {
  serverPageSize.value = size
  serverPageNum.value = 1
  query.value.pageNum = 1
  query.value.pageSize = size
  queryProductList()
}



// ==================== 新增/编辑表单 ====================
const addDialogVisible = ref(false)
const dialogMode = ref<'add' | 'edit'>('add')
const editId = ref<string | null>(null)
const addFormActiveTab = ref<'variants' | 'description' | 'specs'>('variants')
const addFormRef = ref<InstanceType<typeof ElForm>>()
const submitLoading = ref(false)
const productImages = ref<ProductImageDraft[]>([])
const handledProductImageUids = new Set<string>()
let pendingProductImageValidations = 0
let productImageReorderActive = false
let productImageDropSeq = 0
const productImageFileDragOver = ref(false)

const createEmptyVariant = (sort = 1): SkuVariant => ({
  variantSku: '',
  price: 0,
  stockQuantity: 0,
  sortIndex: sort,
  length: 0,
  width: 0,
  height: 0,
  grossWeight: 0,
  images: [''],
  skuAttrValues: []
})

const addForm = ref<{
  id: number| null
  mid: string | null
  name: string | null
  subTitle: string | null
  saleStatus: number
  cateId: number
  cateName: string
  upc: string
  imageUrl: string | null
  site: string | null
  logiCode: string | null
  warranty: number | null
  brand: string
  variants: SkuVariant[]
  detail: SkuDetail
  skuDesc: string
  subImages: (string | null)[]
  zimageList: string[]
}>({
  id: null,
  mid: null,
  upc: '',
  name: null,
  subTitle: null,
  saleStatus: 1,
  cateId: 0,
  cateName: '',
  imageUrl: null,
  site: null,
  logiCode: null,
  warranty: null,
  brand: '',
  variants: [createEmptyVariant(1)],
  detail: { skuDesc: '', techSpecs: '', shippingInfo: '' },
  skuDesc: '',
  subImages: Array.from({ length: 8 }, () => null),
  zimageList: [],
})

const addFormRules = {
  name: [{ required: true, message: '请输入商品标题', trigger: 'blur' }],
  imageUrl: [{ required: true, message: '请选择商品图片', trigger: 'change' }],
  saleStatus: [{ required: true, message: '请选择状态', trigger: 'change' }],
  cateName: [{ required: true, message: '请选择分类', trigger: 'change' }],
  site: [{ required: true, message: '请选择国家站点', trigger: 'change' }],
  logiCode: [{ required: true, message: '请选择运费模版', trigger: 'change' }],
  upc: [{ required: true, message: '请输入UPC/EAN', trigger: 'blur' }],
  zimageList: [{ type: 'array', required: true, min: 1, message: '请上传详情图', trigger: 'change' }],
}


// 批量上传图片JS 方法开始 ==================================

/** 对调数组中两个位置的元素，其余位置不变 */
const swapListItems = <T,>(list: T[], fromIndex: number, toIndex: number): T[] => {
  if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length ||
      fromIndex === toIndex
  ) {
    return list
  }
  const next = [...list]
  const temp = next[fromIndex]
  next[fromIndex] = next[toIndex]
  next[toIndex] = temp
  return next
}

const clearSwapTargetHighlight = (listEl: HTMLElement | null) => {
  listEl?.querySelectorAll('.sortable-swap-target').forEach((el) => {
    el.classList.remove('sortable-swap-target')
  })
}

/**
 * 图片拖拽排序。
 * onMove 返回 false，避免 Sortable 直接改 DOM 后和 Vue 列表抢顺序。
 * mode 为 swap 时松开后交换两张；为 move 时插入目标位置，其余图片保持相对顺序并让位。
 */
const createImageSwapSortable = (
    listEl: HTMLElement,
    options: {
      getUrls: () => string[]
      setUrls: (urls: string[]) => void
      onAfterSwap?: () => void
      onDragActiveChange?: (active: boolean) => void
      itemSelector?: string
      mode?: 'swap' | 'move'
    }
): Sortable => {
  let fromIndex: number | null = null
  let toIndex: number | null = null
  const itemSelector = options.itemSelector || '.el-upload-list__item'

  const getImageItems = () =>
      Array.from(listEl.querySelectorAll(itemSelector)) as HTMLElement[]

  return new Sortable(listEl, {
    animation: 180,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    draggable: itemSelector,
    // 仅预览/删除图标不启动拖拽，整张图片其余区域可拖
    filter: '.el-upload--picture-card, .image-action-btn, .product-image-picker',
    preventOnFilter: true,
    onStart: (evt) => {
      options.onDragActiveChange?.(true)
      fromIndex = evt.oldDraggableIndex ?? evt.oldIndex ?? null
      toIndex = fromIndex
    },
    onMove: (evt) => {
      // 禁止落到上传按钮上，并阻止默认插入位移
      const related = evt.related as HTMLElement | undefined
      if (
          related?.classList?.contains('el-upload--picture-card') ||
          related?.closest?.('.el-upload--picture-card, .product-image-picker')
      ) {
        return false
      }
      const items = getImageItems()
      const relatedIndex = items.indexOf(evt.related as HTMLElement)
      clearSwapTargetHighlight(listEl)
      if (relatedIndex >= 0) {
        items[relatedIndex]?.classList.add('sortable-swap-target')
        toIndex = relatedIndex
      }
      return false
    },
    onEnd: () => {
      options.onDragActiveChange?.(false)
      clearSwapTargetHighlight(listEl)
      const from = fromIndex
      const to = toIndex
      fromIndex = null
      toIndex = null

      if (from == null || to == null || from === to) return

      const urls = options.getUrls()
      const reordered = (options.mode === 'move' ? moveListItem : swapListItems)(urls, from, to)
      if (reordered === urls) return

      options.setUrls(reordered)
      nextTick(() => {
        options.onAfterSwap?.()
      })
    }
  })
}

// 拖拽实例
let productImageSortable: Sortable | null = null
let productImageInitTimer: ReturnType<typeof setTimeout> | null = null

const getProductImageListEl = (): HTMLElement | null => {
  return document.querySelector('.product-image-list') as HTMLElement | null
}

const destroyProductImageDraggable = () => {
  if (productImageInitTimer) {
    clearTimeout(productImageInitTimer)
    productImageInitTimer = null
  }
  if (productImageSortable) {
    productImageSortable.destroy()
    productImageSortable = null
  }
}

const syncProductImageFormFields = () => {
  const { imageUrl, subImages } = splitProductImageUrls(productImages.value)
  addForm.value.imageUrl = imageUrl || null
  addForm.value.subImages = subImages
}

const clearProductImages = () => {
  revokeLocalProductImagePreviews(productImages.value)
  productImages.value = []
  handledProductImageUids.clear()
  pendingProductImageValidations = 0
  productImageFileDragOver.value = false
  productImageReorderActive = false
  addForm.value.imageUrl = null
  addForm.value.subImages = []
}

const skipImmediateUpload = (_options: UploadRequestOptions) => Promise.resolve()

const initProductImageDraggable = (attempt = 0) => {
  if (productImageInitTimer) {
    clearTimeout(productImageInitTimer)
    productImageInitTimer = null
  }
  if (productImageSortable) {
    productImageSortable.destroy()
    productImageSortable = null
  }

  if (!addDialogVisible.value || addFormActiveTab.value !== 'variants') {
    return
  }

  const uploadList = getProductImageListEl()
  if (!uploadList) {
    if (attempt < 8) {
      productImageInitTimer = setTimeout(() => initProductImageDraggable(attempt + 1), 60)
    }
    return
  }

  if (uploadList.querySelectorAll('.product-image-item').length < 2) {
    return
  }

  productImageSortable = createImageSwapSortable(uploadList, {
    itemSelector: '.product-image-item',
    mode: 'move',
    onDragActiveChange: (active) => {
      productImageReorderActive = active
      if (active) productImageFileDragOver.value = false
    },
    getUrls: () => productImages.value.map((item) => item.uid),
    setUrls: (uids) => {
      const byUid = new Map(productImages.value.map((item) => [item.uid, item]))
      productImages.value = uids
          .map((uid) => byUid.get(uid))
          .filter((item): item is ProductImageDraft => !!item)
      syncProductImageFormFields()
    },
    onAfterSwap: () => {
      initProductImageDraggable()
    }
  })
}

let productImageExceedNotified = false

const handleProductImageExceed = () => {
  if (productImageExceedNotified) return
  productImageExceedNotified = true
  void ElMessageBox.alert(
      `商品图片最多只能选择 ${PRODUCT_IMAGE_MAX} 张（1 张主图 + ${PRODUCT_IMAGE_SUB_MAX} 张副图），请先删除部分图片后再选择`,
      '数量超限',
      {
        confirmButtonText: '知道了',
        type: 'warning'
      }
  ).finally(() => {
    productImageExceedNotified = false
  })
}

// 读取图片尺寸
const loadProductImageSize = (file: File): Promise<{width: number; height: number}> => {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      URL.revokeObjectURL(objectUrl)
      resolve({width, height})
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('图片读取失败'))
    }
    image.src = objectUrl
  })
}

const isProductImageFile = (file: File) => {
  const type = (file.type || '').toLowerCase()
  if (type === 'image/jpeg' || type === 'image/png') return true
  return /\.(jpe?g|png)$/i.test(file.name)
}

// 选择图片时只做本地校验，不正式上传
const beforeImageSelect = async (file: File) => {
  if (!isProductImageFile(file)) {
    ElMessage.error('只能选择 JPG、PNG 图片')
    return false
  }

  if (file.size / 1024 / 1024 > 10) {
    ElMessage.error('图片大小不能超过 10MB')
    return false
  }

  try {
    const {width, height} = await loadProductImageSize(file)
    if (!width || !height || width !== height) {
      ElMessage.error('图片比例须为 1:1（建议 1000×1000）')
      return false
    }
  } catch {
    ElMessage.error('图片读取失败')
    return false
  }

  return true
}

const enqueueProductImageFile = (file: File, uid: string) => {
  if (handledProductImageUids.has(uid)) return
  handledProductImageUids.add(uid)

  if (productImages.value.length + pendingProductImageValidations >= PRODUCT_IMAGE_MAX) {
    handleProductImageExceed()
    return
  }

  pendingProductImageValidations += 1
  void (async () => {
    try {
      const valid = await beforeImageSelect(file)
      if (!valid) return
      if (productImages.value.length >= PRODUCT_IMAGE_MAX) {
        handleProductImageExceed()
        return
      }
      const previewUrl = URL.createObjectURL(file)
      productImages.value.push(createLocalProductImage(file, uid, previewUrl))
      syncProductImageFormFields()
      addFormRef.value?.validateField('imageUrl')
      nextTick(() => {
        initProductImageDraggable()
      })
    } finally {
      pendingProductImageValidations = Math.max(0, pendingProductImageValidations - 1)
    }
  })()
}

const handleProductImageChange = (uploadFile: UploadFile) => {
  const file = uploadFile.raw
  if (!file) return
  enqueueProductImageFile(file, String(uploadFile.uid))
}

const isExternalFileDrag = (event: DragEvent) => {
  if (productImageReorderActive) return false
  const types = event.dataTransfer?.types
  if (!types) return false
  return Array.from(types).includes('Files')
}

const onProductImageFileDragEnter = (event: DragEvent) => {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  productImageFileDragOver.value = true
}

const onProductImageFileDragOver = (event: DragEvent) => {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
  productImageFileDragOver.value = true
}

const onProductImageFileDragLeave = (event: DragEvent) => {
  if (!isExternalFileDrag(event)) return
  const current = event.currentTarget as HTMLElement | null
  const next = event.relatedTarget as Node | null
  if (current && next && current.contains(next)) return
  productImageFileDragOver.value = false
}

const onProductImageFileDrop = (event: DragEvent) => {
  if (!isExternalFileDrag(event)) return
  event.preventDefault()
  event.stopPropagation()
  productImageFileDragOver.value = false

  const files = Array.from(event.dataTransfer?.files || [])
  if (!files.length) return

  const images = files.filter((file) => isProductImageFile(file))
  if (!images.length) {
    ElMessage.error('只能选择 JPG、PNG 图片')
    return
  }
  if (images.length < files.length) {
    ElMessage.warning('已忽略非 JPG、PNG 文件')
  }

  const room = PRODUCT_IMAGE_MAX - productImages.value.length - pendingProductImageValidations
  if (room <= 0) {
    handleProductImageExceed()
    return
  }
  if (images.length > room) {
    handleProductImageExceed()
  }

  const batch = productImageDropSeq
  productImageDropSeq += 1
  images.slice(0, room).forEach((file, index) => {
    enqueueProductImageFile(file, `drop-${batch}-${index}-${file.name}-${file.size}-${file.lastModified}`)
  })
}

const removeProductImage = (uid: string) => {
  const index = productImages.value.findIndex((item) => item.uid === uid)
  if (index === -1) return
  const [removed] = productImages.value.splice(index, 1)
  if (removed) {
    revokeLocalProductImagePreviews([removed])
  }
  syncProductImageFormFields()
  addFormRef.value?.validateField('imageUrl')
  ElMessage.success('图片已移除')
  nextTick(() => {
    initProductImageDraggable()
  })
}

// 批量上传图片JS 方法结束 ==================================

// ==================== 详情图上传 ====================
let detailImageSortable: Sortable | null = null
let detailImageInitTimer: ReturnType<typeof setTimeout> | null = null

/** 稳定 uid，避免按 index 生成导致拖拽后列表重挂载、顺序错乱 */
const detailImageFileList = computed(() => {
  return (addForm.value.zimageList || [])
      .filter((url): url is string => !!url)
      .map((url, index) => ({
        uid: url,
        name: `detail-${index + 1}.jpg`,
        url,
        status: 'success'
      }))
})

const getDetailImageUploadListEl = (): HTMLElement | null => {
  return document.querySelector('.detail-image-uploader .el-upload-list--picture-card') as HTMLElement | null
}

const destroyDetailImageDraggable = () => {
  if (detailImageInitTimer) {
    clearTimeout(detailImageInitTimer)
    detailImageInitTimer = null
  }
  if (detailImageSortable) {
    detailImageSortable.destroy()
    detailImageSortable = null
  }
}

const initDetailImageDraggable = (attempt = 0) => {
  if (detailImageInitTimer) {
    clearTimeout(detailImageInitTimer)
    detailImageInitTimer = null
  }

  if (detailImageSortable) {
    detailImageSortable.destroy()
    detailImageSortable = null
  }

  // 非详情 Tab 或对话框未打开时不初始化
  if (!addDialogVisible.value || addFormActiveTab.value !== 'description') {
    return
  }

  const uploadList = getDetailImageUploadListEl()
  if (!uploadList) {
    if (attempt < 8) {
      detailImageInitTimer = setTimeout(() => initDetailImageDraggable(attempt + 1), 60)
    }
    return
  }

  const itemCount = uploadList.querySelectorAll('.el-upload-list__item').length
  if (itemCount < 2) {
    return
  }

  detailImageSortable = createImageSwapSortable(uploadList, {
    getUrls: () => (addForm.value.zimageList || []).filter((url): url is string => !!url),
    setUrls: (urls) => {
      addForm.value.zimageList = urls
    },
    onAfterSwap: () => {
      initDetailImageDraggable()
    }
  })
}

const scheduleDetailImageDraggable = () => {
  nextTick(() => {
    initDetailImageDraggable()
  })
}

const handleDetailImageExceed = () => {
  ElMessageBox.alert(
      '详情图最多只能上传20张，请先删除部分图片后再上传',
      '上传数量超限',
      {
        confirmButtonText: '知道了',
        type: 'warning'
      }
  )
}

const handleDetailImageSuccess = (response: any, file: any, fileList: any[]) => {
  try {
    const url = response.data || response.url || response
    const fileIndex = fileList.findIndex(f => f.uid === file.uid)
    if (fileIndex !== -1) {
      fileList[fileIndex].url = url
    }
    // 按 fileList 顺序同步，并去重保留首次出现顺序
    const nextList: string[] = []
    fileList.forEach((f) => {
      const itemUrl = f.url || ''
      if (itemUrl && !nextList.includes(itemUrl)) nextList.push(itemUrl)
    })
    addForm.value.zimageList = nextList
    ElMessage.success('详情图上传成功')
    addFormRef.value?.validateField('zimageList')
    scheduleDetailImageDraggable()
  } catch (error) {
    console.error('详情图上传失败:', error)
    ElMessage.error('图片上传失败，请重试')
  }
}

const removeDetailImage = (file: any) => {
  const url = file?.url
  if (!url) return
  const index = addForm.value.zimageList.findIndex((item) => item === url)
  if (index === -1) return

  addForm.value.zimageList.splice(index, 1)
  ElMessage.success('详情图已移除')
  addFormRef.value?.validateField('zimageList')
  scheduleDetailImageDraggable()
}


















const variantStockRules = [
  { required: true, message: '请输入库存', trigger: 'change' },
  {
    validator: (_rule: unknown, value: number, callback: (error?: Error) => void) => {
      if (value == null || value === '') {
        callback(new Error('请输入库存'))
        return
      }
      if (!Number.isInteger(value)) {
        callback(new Error('库存只能输入整数'))
        return
      }
      if (value < 0) {
        callback(new Error('库存不能小于0'))
        return
      }
      callback()
    },
    trigger: 'change',
  },
]

const variantDimensionsRules = [
  {
    required: true,
    validator: (_rule: unknown, value: SkuVariant, callback: (error?: Error) => void) => {
      if (!value?.length || !value?.width || !value?.height) {
        callback(new Error('请填写完整尺寸（长×宽×高）'))
        return
      }
      callback()
    },
    trigger: 'blur',
  },
]

const variantWeightRules = [
  {
    required: true,
    validator: (_rule: unknown, value: number, callback: (error?: Error) => void) => {
      if (value == null || value <= 0) {
        callback(new Error('请输入重量'))
        return
      }
      callback()
    },
    trigger: 'blur',
  },
]

// ==================== 属性选择相关 ====================
const attributeType = ref('')
const attributeValue = ref('')

const queryAttributeTypeSuggestions = (queryString: string, cb: (arg: any) => void) => {
  const dynamicSuggestions = skuAttrList.value?.map(attr => ({ attrName: attr.attrName })) || []
  const uniqueSuggestions = dynamicSuggestions.filter(
      (item, index, self) => index === self.findIndex(s => s.attrName === item.attrName)
  )
  let results = queryString
      ? uniqueSuggestions.filter(item => item.attrName.toLowerCase().includes(queryString.toLowerCase()))
      : uniqueSuggestions
  if (queryString && !uniqueSuggestions.some(item => item.attrName === queryString)) {
    results = [...results, { attrName: queryString }]
  }
  cb(results)
}

const queryAttributeValueSuggestions = (queryString: string, cb: (arg: any) => void) => {
  if (!attributeType.value) {
    cb([])
    return
  }
  let skuAttrValues: SkuAttrValue[] = []
  skuAttrList.value.forEach(item => {
    if (item.attrName === attributeType.value) {
      skuAttrValues = item.attrValues || []
    }
  })
  if (queryString) {
    skuAttrValues = skuAttrValues.filter(item => item.attrValue.toLowerCase().includes(queryString.toLowerCase()))
  }
  if (queryString && !skuAttrValues.some(item => item.attrValue === queryString)) {
    skuAttrValues = [...skuAttrValues, { attrValue: queryString }]
  }
  cb(skuAttrValues)
}

const handleAttributeTypeSelect = (item: any) => {
  attributeType.value = item.attrName
  attributeValue.value = ''
}
const saveAttributeType = () => {}
const handleAttributeValueSelect = (item: any) => {
  attributeValue.value = item.attrValue
}
const saveAttributeValue = () => {}

// 修改：添加 try-catch 处理网络错误
const addAttributePair = async (variant: SkuVariant) => {
  if (!attributeType.value || !attributeValue.value) {
    ElMessage.warning('请先选择属性类型并输入属性值')
    return
  }
  let values = variant.skuAttrValues = variant.skuAttrValues || []
  const existingIndex = values.findIndex(attr => attr.attrName === attributeType.value)
  if (existingIndex !== -1) {
    values[existingIndex] = { attrName: attributeType.value, attrValue: attributeValue.value }
    ElMessage.success(`${attributeType.value}: 已更新为 ${attributeValue.value}`)
  } else {
    values.push({ attrName: attributeType.value, attrValue: attributeValue.value })
    ElMessage.success(`${attributeType.value}: ${attributeValue.value} 已添加`)
  }
  try {
    await addAttrAndValue({ attrName: attributeType.value, attrValue: attributeValue.value })
    await querySkuAttr()
    attributeType.value = ''
    attributeValue.value = ''
  } catch (error) {
    ElMessage.error('保存属性失败，可能是重复属性或网络错误，请重试')
    console.error('addAttrAndValue error:', error)
  }
}

const removeAttributePair = (values: SkuAttrValue[], index: number) => {
  values.splice(index, 1)
  ElMessage.success('已移除该属性')
}

// ==================== 变体管理 ====================
const addVariantRow = () => {
  const maxSort = Math.max(...addForm.value.variants.map(v => v.sortIndex || 0), 0)
  addForm.value.variants.push(createEmptyVariant(maxSort + 1))
}

const removeVariantRow = (index: number) => {
  if (addForm.value.variants.length <= 1) {
    ElMessage.warning('至少保留一个变体')
    return
  }
  addForm.value.variants.splice(index, 1)
  // 重新排序
  addForm.value.variants.forEach((v, i) => { v.sortIndex = i + 1 })
}

const handleVariantImageUploadSuccess = (response: any, file: any, variantIndex: number, imgIndex: number) => {
  try {
    // 根据服务器返回的数据结构获取 URL
    const url = response.data || response.url || response

    // 更新特定变体的特定图片索引
    addForm.value.variants[variantIndex].images[imgIndex] = url
    ElMessage.success('图片上传成功')
  } catch (error) {
    console.error('图片上传失败:', error)
    ElMessage.error('图片上传失败，请重试')
  }
}






const addVariantImage = (variantIndex: number) => {
  addForm.value.variants[variantIndex].images.push('')
}

const removeVariantImage = (variantIndex: number, imgIndex: number) => {
  const images = addForm.value.variants[variantIndex].images
  if (images.length <= 1) return
  images.splice(imgIndex, 1)
}

const handleVariantImageUpload = async (variantIndex: number, imgIndex: number, file: any) => {
  const rawFile = file.raw
  if (!rawFile) return
  if (!rawFile.type.startsWith('image/')) {
    ElMessage.error('只能上传图片文件')
    return
  }
  if (rawFile.size > 2 * 1024 * 1024) {
    ElMessage.error('图片大小不能超过 2MB')
    return
  }
  try {
    const base64 = await fileToBase64(rawFile)
    addForm.value.variants[variantIndex].images[imgIndex] = base64
    ElMessage.success('图片已加载')
  } catch {
    ElMessage.error('图片读取失败')
  }
}

// ==================== 图片预览 ====================
const previewDialogVisible = ref(false)
const previewImageUrl = ref('')
const previewImage = (url: string) => {
  if (!url) return
  previewImageUrl.value = url
  previewDialogVisible.value = true
}

// ==================== 分类选择（新增/编辑） ====================
const selectedCategoryName = ref('')

const openCategorySelector = () => {
  categoryTreeVisible.value = true
  if (categoryTreeData.value.length === 0) {
    querySkuCategory()
  }
}

const closeCategorySelector = () => {
  categoryTreeVisible.value = false
  categorySearchKeyword.value = ''
  filteredCategoryTreeData.value = [...categoryTreeData.value]
}

const confirmCategorySelection = () => {
  if (!addForm.value.cateId) {
    ElMessage.warning('请先选择一个分类')
    return
  }
  closeCategorySelector()
}

const searchCategory = (keyword: string) => {
  // 本地过滤（也可调用API，但本地足够）
  if (!keyword.trim()) {
    filteredCategoryTreeData.value = [...categoryTreeData.value]
    return
  }
  const search = keyword.trim().toLowerCase()
  const filterTree = (nodes: SkuCategory[]): SkuCategory[] => {
    const result: SkuCategory[] = []
    for (const node of nodes) {
      const children = node.childrenList ? filterTree(node.childrenList) : []
      if (node.cateName.toLowerCase().includes(search) || children.length > 0) {
        result.push({ ...node, childrenList: children })
      }
    }
    return result
  }
  filteredCategoryTreeData.value = filterTree(categoryTreeData.value)
}

const handleNodeClick = (data: SkuCategory) => {
  const isLeafNode = !data.childrenList || data.childrenList.length === 0
  if (!isLeafNode) {
    ElMessage.warning('请选择最末级分类')
    return
  }
  if (!data.id) {
    ElMessage.warning('请选择分类')
    return
  }
  addForm.value.cateId = data.id
  addForm.value.cateName = data.cateName
  selectedCategoryName.value = data.cateName
  ElMessage.success(`已选择分类: ${data.cateName}`)
}

// ==================== API 调用 ====================
const querySkuCategory = async () => {
  const res = await categoryList({ cateName: '', enableFlag: 1 })
  filteredCategoryTreeData.value = res.data
  categoryTreeData.value = res.data
}

const querySkuAttr = async () => {
  const res = await queryAttr()
  skuAttrList.value = res.data
}

const queryLogiOptions = async () => {
  try {
    const res: any = await queryLogiList()
    const data = Array.isArray(res) ? res : res?.data
    const list = Array.isArray(data) ? data : []
    logiOptions.value = list.filter((item: LogiTemplate) => item?.logiCode)
  } catch (error) {
    console.error('获取运费模版失败:', error)
    logiOptions.value = []
  }
}

const queryProductList = async () => {
  try {
    const params = {
      ...query.value,
      cateId: query.value.cateId ?? null,
      saleStatus: query.value.saleStatus ?? null,
    }
    const res = await queryProduct(params)
    const records = res.data?.records || []
    serverTotal.value = res.data?.total ?? 0
    skuList.value = records.map((item: Sku) => ({
      ...item,
      operator: item.operator || 'Admin',
      operationTime: item.operationTime || getCurrentTime()
    }))
  } catch (error) {
    console.error('获取商品列表失败:', error)
  }
}

// ==================== 表格操作 ====================
const onSelectionChange = (selection: ProductItem[]) => {
  selectedRows.value = selection
}
const onSearch = () => {
  serverPageNum.value = 1
  query.value.pageNum = 1
  queryProductList()
}
const onReset = () => {
  query.value = { name: '', sku: '', saleStatus: null, cateId: null, pageNum: 1, pageSize: 20 }
  serverPageNum.value = 1
  serverPageSize.value = 20
  selectedRows.value = []
  queryProductList()
  ElMessage.success('筛选条件已重置')
}

// ==================== 新增商品 ====================
const openAddDialog = () => {
  dialogMode.value = 'add'
  editId.value = null
  resetForm()
  queryLogiOptions()
  addDialogVisible.value = true
}

// 等待DOM渲染完成后初始化拖拽
nextTick(() => {
  initProductImageDraggable()
})

// 监听对话框打开，在对话框打开后初始化拖拽
watch(addDialogVisible, (visible) => {
  if (visible) {
    nextTick(() => {
      initProductImageDraggable()
      scheduleDetailImageDraggable()
    })
  } else {
    destroyProductImageDraggable()
    destroyDetailImageDraggable()
  }
})
// 监听 Tab 切换，切换到图片 / 详情描述 Tab 时重新初始化拖拽
watch(addFormActiveTab, (newTab) => {
  if (newTab === 'variants') {
    destroyDetailImageDraggable()
    nextTick(() => {
      initProductImageDraggable()
    })
  } else if (newTab === 'description') {
    destroyProductImageDraggable()
    scheduleDetailImageDraggable()
  } else {
    destroyProductImageDraggable()
    destroyDetailImageDraggable()
  }
})


const resetForm = () => {
  clearProductImages()
  addForm.value = {
    id: null,
    mid: null,
    name: null,
    subTitle: null,
    saleStatus: 1,
    cateId: 0,
    cateName: '',
    imageUrl: null,
    site: null,
    logiCode: null,
    warranty: null,
    brand: '',
    subImages: [],
    zimageList: [],
    variants: [createEmptyVariant(1)],
    detail: { skuDesc: '', techSpecs: '', shippingInfo: '' },
    skuDesc: '',
  }
  addFormActiveTab.value = 'variants'
  addFormRef.value?.clearValidate()
}

const handleProductDialogBeforeClose = (done: () => void) => {
  if (submitLoading.value) return
  done()
}

const onDialogClose = () => {
  if (submitLoading.value) return
  resetForm()
  destroyProductImageDraggable()
  destroyDetailImageDraggable()
}

const handleDialogOpen = () => {
  nextTick(() => {
    initProductImageDraggable()
    scheduleDetailImageDraggable()
  })
}

// ==================== 编辑商品 ====================
const openEditDialog = async (row: ProductItem) => {
  if (isProductOnSale(row)) {
    ElMessage.warning('已上架的商品无法编辑，请先下架')
    return
  }
  dialogMode.value = 'edit'
  const product = await getProductByMid(row.sku);
  queryLogiOptions()
  // 获取分类名称
  const findCategoryNameById = (id: number, categories: SkuCategory[]): string | null => {
    for (const category of categories) {
      if (category.id === id) {
        return category.cateName;
      }
      if (category.childrenList && category.childrenList.length > 0) {
        const found = findCategoryNameById(id, category.childrenList);
        if (found) return found;
      }
    }
    return null;
  };
  // 获取分类名称
  const categoryName = findCategoryNameById(row.cateId, categoryTreeData.value) || '';

  // 处理变体中的属性类型和属性值回显
  const processedVariants = product.variants.map(variant => {
    // 确保 skuAttrValues 存在且为数组
    const skuAttrValues = Array.isArray(variant.skuAttrValues) ? variant.skuAttrValues : [];

    // 如果没有属性值，则创建一个空的属性对象
    // if (skuAttrValues.length === 0) {
    //   skuAttrValues.push({ attrName: '', attrValue: '' });
    // }
    return {
      ...variant,
      // 变体未单独维护 upcEan 时，回显商品顶层的 upc 兜底
      upcEan: variant.upcEan ?? product.upc ?? '',
      skuAttrValues: skuAttrValues
    };
  });

  addForm.value = {
    name: product.name || null,
    id: product.id || null,
    mid: product.mid || null,
    upc: product.upc ?? '',
    subTitle: product.subTitle || null,
    saleStatus: product.saleStatus ?? 1,
    cateId: product.cateId || 0,
    cateName: categoryName,
    imageUrl: product.imageUrl || null,
    site: product.site || null,
    logiCode: product.variants?.[0]?.logiCode || (product as Sku).logiCode || null,
    warranty: product.warranty ?? null,
    brand: (product as Sku & { brand?: string | null }).brand ?? '',
    subImages: product.subImages || [],
    zimageList: product.zimageList || [],
    variants: processedVariants,
    detail: product.detail || {},
    skuDesc: '',
  }

  revokeLocalProductImagePreviews(productImages.value)
  handledProductImageUids.clear()
  pendingProductImageValidations = 0
  productImages.value = hydrateProductImages(product.imageUrl, product.subImages)
  syncProductImageFormFields()

  addForm.value.variants.forEach(v => {
    if (!v.skuAttrValues) v.skuAttrValues = []
    if (!v.images || v.images.length === 0) v.images = ['']
  })

  addFormActiveTab.value = 'variants'
  addDialogVisible.value = true
}

// ==================== 提交商品 ====================
const submitProduct = () => {
  if (submitLoading.value) return
  addFormRef.value?.validate(async (valid, fields) => {
    if (!valid) {
      ElMessage.warning('请完善表单信息')
      if (fields?.imageUrl) {
        addFormActiveTab.value = 'variants'
      } else if (fields?.['detail.skuDesc'] || fields?.zimageList || fields?.['detail.shippingInfo']) {
        addFormActiveTab.value = 'description'
      }
      return
    }
    const skus = addForm.value.variants.map(v => v.variantSku?.trim()).filter(Boolean)
    if (new Set(skus).size !== skus.length) {
      ElMessage.error('变体 SKU 不能重复，请修改后重试')
      addFormActiveTab.value = 'variants'
      return
    }
    var length = addForm.value.variants.length;
    // 检查所有变体的属性类型和数量是否一致
    if (length > 1) {
      const firstVariantAttrs = addForm.value.variants[0].skuAttrValues || [];
      if (firstVariantAttrs.length === 0){
        ElMessage.error(`多个变体必须要选择变体属性以及属性值`);
        return;
      }
      const firstVariantAttrNames = firstVariantAttrs.map(attr => attr.attrName).sort();
      for (let i = 1; i < addForm.value.variants.length; i++) {
        const currentVariantAttrs = addForm.value.variants[i].skuAttrValues || [];
        const currentVariantAttrNames = currentVariantAttrs.map(attr => attr.attrName).sort();
        // 检查属性数量是否一致
        if (firstVariantAttrs.length !== currentVariantAttrs.length) {
          ElMessage.error(`变体 1 和变体 ${i + 1} 的属性数量不一致`);
          addFormActiveTab.value = 'variants';
          return;
        }

        // 检查属性类型是否一致
        for (let j = 0; j < firstVariantAttrNames.length; j++) {
          if (firstVariantAttrNames[j] !== currentVariantAttrNames[j]) {
            ElMessage.error(`变体 1 和变体 ${i + 1} 的属性类型不一致`);
            addFormActiveTab.value = 'variants';
            return;
          }
        }
      }
    }
    // 检查变体之间是否有足够的差异化（不能所有属性值都相同）
    for (let i = 0; i < addForm.value.variants.length; i++) {
      for (let j = i + 1; j < addForm.value.variants.length; j++) {
        const variant1Attrs = addForm.value.variants[i].skuAttrValues || [];
        const variant2Attrs = addForm.value.variants[j].skuAttrValues || [];
        // 检查这两个变体的属性值是否完全相同
        let allAttrsMatch = true;
        if (variant1Attrs.length === variant2Attrs.length && variant1Attrs.length > 0) {
          for (let k = 0; k < variant1Attrs.length; k++) {
            // 找到对应的属性值进行比较
            const attr1 = variant1Attrs[k];
            const matchingAttr2 = variant2Attrs.find(attr => attr.attrName === attr1.attrName);

            if (!matchingAttr2 || attr1.attrValue !== matchingAttr2.attrValue) {
              allAttrsMatch = false;
              break;
            }
          }
          if (allAttrsMatch) {
            ElMessage.error(`变体 ${i + 1} 和变体 ${j + 1} 的属性值完全相同，请确保变体之间有足够的差异化`);
            addFormActiveTab.value = 'variants';
            return;
          }
        }
      }
    }

    for (let i = 0; i < addForm.value.variants.length; i++) {
      const v = addForm.value.variants[i]
      if (!v.variantSku?.trim()) {
        ElMessage.error(`变体 ${i + 1} 的 SKU 不能为空`)
        addFormActiveTab.value = 'variants'
        return
      }
      if (v.price == null || v.price < 0) {
        ElMessage.error(`变体 ${i + 1} 的价格无效`)
        addFormActiveTab.value = 'variants'
        return
      }
      if (v.stockQuantity == null || v.stockQuantity < 0) {
        ElMessage.error(`变体 ${i + 1} 的库存无效`)
        addFormActiveTab.value = 'variants'
        return
      }
      v.images = v.images.filter(img => img && img.trim() !== '')
      if (v.images.length === 0) v.images = ['']
    }
    addForm.value.variants.forEach((v, idx) => { v.sortIndex = idx + 1 })

    submitLoading.value = true
    const loading = ElLoading.service({ text: '正在保存商品...', lock: true })
    try {
      const { imageUrl, files, fileIndexes, urls, urlIndexes } = buildSkuImageSubmitPayload(productImages.value)

      const submitData: Sku = {
        id: addForm.value.id,
        name: addForm.value.name || '',
        subTitle: addForm.value.subTitle || '',
        saleStatus: addForm.value.saleStatus,
        brand: addForm.value.brand,
        cateId: addForm.value.cateId,
        upc: addForm.value.upc,
        imageUrl,
        site: addForm.value.site || '',
        warranty: addForm.value.warranty ?? null,
        skuDesc: addForm.value.skuDesc || '',
        zimageList: addForm.value.zimageList || [],
        variants: addForm.value.variants.map((variant) => ({
          ...variant,
          logiCode: addForm.value.logiCode,
        })),
        detail: addForm.value.detail,
      }

      const data = await addProduct(submitData, { files, fileIndexes, urls, urlIndexes })
      if (data.code === 200){
        ElMessage.success('操作成功');
      }
      submitLoading.value = false
      loading.close()
      addDialogVisible.value = false
      queryProductList()
    } catch (error) {
      const err = error as Error & { apiCode?: number }
      if (!err?.apiCode) {
        ElMessage.error(err?.message || '保存失败，请重试')
      }
    } finally {
      submitLoading.value = false
      loading.close()
    }
  })
}

// ==================== 删除商品 ====================
const handleDelete = (row: ProductItem) => {
  if (isProductOnSale(row)) {
    ElMessage.warning('已上架的商品无法删除，请先下架')
    return
  }
  ElMessageBox.confirm(
      `确定要删除商品「${row.name || row.title}」吗？此操作不可撤销。`,
      '删除确认',
      { confirmButtonText: '确定删除', cancelButtonText: '取消', type: 'warning' }
  ).then(async () => {
    if (row.id){
      await deleteProduct(row.id)
      ElMessage.success('删除成功')
      await queryProductList()
    }
  }).catch(() => {})
}

// ==================== 批量上下架 ====================
const batchUpdateStatus = (targetStatus: number)  =>  {
  if (!selectedRows.value.length) {
    ElMessage.warning('请先选择商品')
    return
  }
  const statusText = targetStatus === 1 ? '上架' : '下架'
  const needUpdate = selectedRows.value.filter(item => item.saleStatus !== targetStatus)
  if (needUpdate.length === 0) {
    ElMessage.warning(`所选商品均已${statusText}，无需操作`)
    return
  }
  ElMessageBox.confirm(
      `确定要将选中的 ${needUpdate.length} 件商品${statusText}吗？`,
      `批量${statusText}`,
      { confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning' }
  ).then(async () => {
    await batchUpdateSaleStatus( {saleStatus:targetStatus,ids:needUpdate.map(item => item.id)})
    await queryProductList();
    ElMessage.success(`已成功${statusText} ${needUpdate.length} 件商品`)
    selectedRows.value = []
  }).catch(() => {})
}

// ==================== 同步库存 ====================
const syncStock = () => {
  ElMessageBox.confirm('确定要同步所有商品的库存吗？库存将随机生成新值（演示功能）。', '同步库存', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
  }).then(() => {
    const nowTime = getCurrentTime()
    const operator = getCurrentOperator()
    skuList.value = skuList.value.map(item => {
      const variants = item.variants || []
      const newTotalStock = Math.floor(Math.random() * 1000) + 1
      const newVariants = variants.map(v => ({ ...v, stockQuantity: 0 }))
      let remaining = newTotalStock
      for (let i = 0; i < newVariants.length - 1; i++) {
        const maxAlloc = remaining - (newVariants.length - i - 1)
        if (maxAlloc > 0) {
          const alloc = Math.floor(Math.random() * (maxAlloc + 1))
          newVariants[i].stockQuantity = alloc
          remaining -= alloc
        }
      }
      if (newVariants.length > 0) {
        newVariants[newVariants.length - 1].stockQuantity = remaining
      }
      return { ...item, variants: newVariants, operator, operationTime: nowTime }
    })
    ElMessage.success('库存同步完成')
    selectedRows.value = []
  }).catch(() => {})
}

// ==================== 导入导出 ====================
const importDialogVisible = ref(false)
const importFile = ref<File>()
const importLoading = ref(false)
const importUploadKey = ref(0)

const openImportDialog = () => {
  importFile.value = undefined
  importUploadKey.value++
  importDialogVisible.value = true
}

const handleImportFileChange = (file: any) => {
  importFile.value = file.raw
}


const executeImport = async () => {
  if (!importFile.value) {
    ElMessage.warning('请选择要导入的CSV文件')
    return
  }
  if (!importFile.value.name.endsWith('.csv')) {
    ElMessage.error('请选择CSV格式的文件')
    return
  }
  importLoading.value = true
  try {
    const formData = new FormData()
    formData.append('file', importFile.value)
    let res: any = await importSkuCsv(formData)
    console.log(res)
    importDialogVisible.value = false
    queryProductList()
  } catch (error: any) {
    ElMessage.error(`导入失败：${error.message}`)
  } finally {
    importLoading.value = false
  }
}

// ==================== 导入SKU图片 ====================
/** 图片导入模板文件名（与后端 downloadTemp 约定的模板） */
const SKU_IMAGE_IMPORT_TEMPLATE = 'import_sku_image_tmp.xlsx'
/** 图片导入文件大小上限：10MB */
const SKU_IMAGE_IMPORT_MAX_SIZE = 10 * 1024 * 1024

const imageImportDialogVisible = ref(false)
const imageImportFile = ref<File>()
const imageImportLoading = ref(false)
const imageImportUploadKey = ref(0)

const openImageImportDialog = () => {
  imageImportFile.value = undefined
  imageImportUploadKey.value++
  imageImportDialogVisible.value = true
}

const handleImageImportFileChange = (file: UploadFile) => {
  imageImportFile.value = file.raw
}

const downloadImageImportTemplate = async () => {
  try {
    await downloadTemplate(SKU_IMAGE_IMPORT_TEMPLATE)
  } catch {
    ElMessage.error('模板下载失败')
  }
}

const executeImageImport = async () => {
  const file = imageImportFile.value
  if (!file) {
    ElMessage.warning('请选择要导入的Excel文件')
    return
  }
  if (!/\.xlsx$/i.test(file.name)) {
    ElMessage.error('请选择xlsx格式的文件')
    return
  }
  if (file.size > SKU_IMAGE_IMPORT_MAX_SIZE) {
    ElMessage.error('文件大小不能超过10MB')
    return
  }
  imageImportLoading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    await importSkuImageExcel(formData)
    imageImportDialogVisible.value = false
    imageImportFile.value = undefined
    ElMessage.success('图片导入完成')
    queryProductList()
  } catch (error: any) {
    ElMessage.error(`图片导入失败：${error.message}`)
  } finally {
    imageImportLoading.value = false
  }
}

/** 导出共用逻辑：有勾选行时导出选中项，否则按当前筛选条件导出全部；fields 为空则导出全部列 */
const runExport = async (fields?: string[]): Promise<boolean> => {
  const hasSelection = selectedRows.value.length > 0;
  const ids = hasSelection ? selectedRows.value.map(r => r.id).filter(Boolean) as number[] : undefined
  const loading = ElLoading.service({ text: '正在导出...', lock: true })
  try {
    await exportSkuCsv({
      name: query.value.name || undefined,
      sku: query.value.sku || undefined,
      saleStatus: query.value.saleStatus ?? undefined,
      cateId: query.value.cateId ?? undefined,
      ids,
      fields,
    })
    ElMessage.success('导出成功')
    return true
  } catch (err: any) {
    const message = err?.response?.data?.message || err?.message || '导出失败'
    ElMessage.error(message)
    return false
  } finally {
    loading.close()
  }
}

const executeExport = () => runExport()

// ==================== 自定义导出 ====================
/** 可选导出字段，来自导入模板的列定义 */
const productExportFields = PRODUCT_EXPORT_FIELDS
const customExportDialogVisible = ref(false)
/** 已勾选的导出字段，打开弹窗时默认全选 */
const customExportFields = ref<string[]>([...PRODUCT_EXPORT_FIELD_KEYS])
const customExportLoading = ref(false)

const isAllExportFieldsChecked = computed(
  () => customExportFields.value.length === productExportFields.length,
)
const isExportFieldsIndeterminate = computed(
  () => customExportFields.value.length > 0 && !isAllExportFieldsChecked.value,
)

const openCustomExportDialog = () => {
  customExportFields.value = [...PRODUCT_EXPORT_FIELD_KEYS]
  customExportDialogVisible.value = true
}

const toggleAllExportFields = (checked: boolean | string | number) => {
  customExportFields.value = checked ? [...PRODUCT_EXPORT_FIELD_KEYS] : []
}

const executeCustomExport = async () => {
  if (customExportFields.value.length === 0) {
    ElMessage.warning('请至少勾选一个导出字段')
    return
  }
  customExportLoading.value = true
  try {
    const success = await runExport([...customExportFields.value])
    if (success) {
      customExportDialogVisible.value = false
    }
  } finally {
    customExportLoading.value = false
  }
}

// ==================== 批量更新 ====================
/** 批量更新文件大小上限：10MB（与导入保持一致） */
const BATCH_UPDATE_MAX_SIZE = 10 * 1024 * 1024

const batchUpdateDialogVisible = ref(false)
const batchUpdateFile = ref<File>()
const batchUpdateLoading = ref(false)
const batchUpdateUploadKey = ref(0)

const openBatchUpdateDialog = () => {
  batchUpdateFile.value = undefined
  batchUpdateUploadKey.value++
  batchUpdateDialogVisible.value = true
}

const handleBatchUpdateFileChange = (file: UploadFile) => {
  batchUpdateFile.value = file.raw
}

/** 校验不通过记录的下载文件名（后端未下发 content-disposition 时使用） */
const buildBatchUpdateFailFileName = () => {
  const pad = (value: number) => String(value).padStart(2, '0')
  const now = new Date()
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  return `sku_batch_update_fail_${stamp}.csv`
}

const downloadBatchUpdateFailCsv = (blob: Blob) => {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = buildBatchUpdateFailFileName()
  link.click()
  URL.revokeObjectURL(link.href)
}

/**
 * 处理批量更新响应并返回提示语：
 * - 后端返回 CSV 文件流时触发下载（请求拦截器已下载的返回空值，此处为 content-type 不匹配时的兜底）
 * - 后端返回 JSON（例如全部校验通过）时取其中的 message
 */
const handleBatchUpdateResult = async (res: unknown): Promise<string> => {
  if (!res) return ''
  if (res instanceof Blob) {
    if (res.type.includes('json')) {
      try {
        const json: any = JSON.parse(await res.text())
        return String(json?.message || '')
      } catch {
        return ''
      }
    }
    downloadBatchUpdateFailCsv(res)
    return ''
  }
  return String((res as any)?.message || '')
}

const executeBatchUpdate = async () => {
  const file = batchUpdateFile.value
  if (!file) {
    ElMessage.warning('请选择要更新的CSV文件')
    return
  }
  if (!/\.csv$/i.test(file.name)) {
    ElMessage.error('请选择CSV格式的文件')
    return
  }
  if (file.size > BATCH_UPDATE_MAX_SIZE) {
    ElMessage.error('文件大小不能超过10MB')
    return
  }
  batchUpdateLoading.value = true
  try {
    const formData = new FormData()
    formData.append('file', file)
    // 存在校验不通过记录时后端直接返回 CSV 文件流，由请求拦截器触发下载
    const res: any = await updateSkuByBatch(formData, buildBatchUpdateFailFileName())
    const tip = await handleBatchUpdateResult(res)
    ElMessage.success(tip || '批量更新完成，校验不通过的记录已导出为CSV文件')
    batchUpdateDialogVisible.value = false
    batchUpdateFile.value = undefined
    queryProductList()
  } catch (error: any) {
    const message = error?.response?.data?.message || error?.message || '请稍后重试'
    ElMessage.error(`批量更新失败：${message}`)
  } finally {
    batchUpdateLoading.value = false
  }
}

// ==================== 生命周期 ====================
onMounted(() => {
  querySkuAttr()
  querySkuCategory()
  queryLogiOptions()
  queryProductList()
})

onBeforeUnmount(() => {
  destroyProductImageDraggable()
  destroyDetailImageDraggable()
  clearProductImages()
})
</script>

<style scoped lang="scss">
// SKU 单元格内复制图标
.sku-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}

.sku-copy-icon {
  flex-shrink: 0;
  color: var(--el-color-primary);
  cursor: pointer;

  &:hover {
    opacity: 0.75;
  }
}
.main-image-uploader,
.sub-image-uploader,
.detail-image-uploader,
.product-image-uploader {
  :deep(.el-upload--picture-card) {
    width: 120px;
    height: 120px;
    border: 2px dashed #d1d5db;
    border-radius: 8px;
    background-color: #f9fafb;
    transition: all 0.3s ease;

    &:hover {
      border-color: #3b82f6;
      background-color: #eff6ff;
    }
  }

  .upload-placeholder {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    color: #9ca3af;

    .el-icon {
      font-size: 24px;
    }

    .upload-text {
      font-size: 13px;
      text-align: center;
    }
  }

  .uploaded-image-preview {
    position: relative;
    width: 100%;
    height: 100%;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 4px;
    }

    .image-actions {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      background-color: rgba(0, 0, 0, 0.5);
      opacity: 0;
      transition: opacity 0.3s ease;

      .el-icon {
        font-size: 24px;
        color: white;
        cursor: pointer;

        &:hover {
          transform: scale(1.2);
        }
      }
    }

    &:hover .image-actions {
      opacity: 1;
    }
  }
}

// 拖拽相关样式
.sortable-ghost {
  opacity: 0.45;
  background-color: #f0f9ff;
}

.sortable-chosen {
  box-shadow: 0 0 10px rgba(64, 158, 255, 0.5);
}

.sortable-drag {
  opacity: 0.9;
  transform: scale(1.04);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

:deep(.sortable-swap-target) {
  outline: 2px solid #3b82f6;
  outline-offset: -2px;
  box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.25);
}

// 图片上传容器（垂直布局：上传框在上，提示文字在下）
.image-upload-wrapper-vertical {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 8px;

  .upload-hint-text-vertical {
    font-size: 13px;
    color: #6b7280;
    line-height: 1.6;
  }
}

.sub-image-uploader,
.detail-image-uploader,
.product-image-uploader {
  :deep(.el-upload-list--picture-card) {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  :deep(.el-upload-list__item) {
    overflow: hidden;
  }

  .product-image-list {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    align-items: flex-start;
    border-radius: 8px;
  }

  &.is-file-dragover .product-image-list {
    outline: 2px dashed #3b82f6;
    outline-offset: 4px;
    background: rgba(59, 130, 246, 0.06);
  }

  .product-image-drop-mask {
    position: absolute;
    inset: 0;
    z-index: 5;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: rgba(239, 246, 255, 0.9);
    color: #1d4ed8;
    font-size: 14px;
    font-weight: 600;
    pointer-events: none;
  }

  .product-image-item {
    width: 120px;
    height: 120px;
    overflow: hidden;
    border-radius: 8px;
    position: relative;
    border: 1px solid #e5e7eb;
    background: #f9fafb;
  }

  :deep(.product-image-picker.el-upload--picture-card),
  :deep(.product-image-picker .el-upload--picture-card) {
    width: 120px;
    height: 120px;
    margin: 0;
  }

  :deep(.product-image-picker .upload-text) {
    margin-top: 4px;
    font-size: 13px;
    color: #9ca3af;
  }

  .main-image-badge,
  .pending-image-badge {
    position: absolute;
    z-index: 2;
    padding: 1px 6px;
    border-radius: 4px;
    color: #fff;
    font-size: 12px;
    line-height: 18px;
    pointer-events: none;
  }

  .main-image-badge {
    top: 4px;
    left: 4px;
    background: rgba(59, 130, 246, 0.95);
  }

  .pending-image-badge {
    bottom: 4px;
    left: 4px;
    background: rgba(245, 158, 11, 0.95);
  }

  .sub-image-item,
  .detail-image-item {
    position: relative;
    width: 100%;
    height: 100%;
    cursor: grab;
    user-select: none;

    img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      border-radius: 4px;
      pointer-events: none;
    }

    .image-actions {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      background-color: rgba(0, 0, 0, 0.5);
      opacity: 0;
      transition: opacity 0.3s ease;
      z-index: 1;
      pointer-events: none;

      .image-action-btn {
        font-size: 16px;
        color: white;
        cursor: pointer;
        pointer-events: auto;

        &:hover {
          transform: scale(1.2);
        }
      }
    }

    &:hover .image-actions {
      opacity: 1;
    }

    .drag-handle {
      position: absolute;
      top: 4px;
      right: 4px;
      width: 24px;
      height: 24px;
      display: flex;
      align-items: center;
      justify-content: center;
      background-color: rgba(255, 255, 255, 0.95);
      border-radius: 4px;
      cursor: grab;
      z-index: 2;
      color: #374151;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15);
      pointer-events: none;

      &:active {
        cursor: grabbing;
      }

      .el-icon {
        font-size: 14px;
      }
    }
  }

  .sub-image-item:active,
  .detail-image-item:active,
  .product-image-item:active {
    cursor: grabbing;
  }
}

// 批量上传图片样式结束

.image-preview-container {
  position: relative;
  width: 120px;
  height: 120px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #f5f7fa;
  .el-image {
    width: 100%;
    height: 100%;
  }
}

.filter-wrapper {
  display: flex;
  align-items: flex-start;
  gap: 24px;
  padding: 16px 0;
  flex-wrap: wrap;
}
.filter-status {
  display: flex;
  align-items: center;
  flex-shrink: 0;
}
.filter-label {
  color: #606266;
  font-size: 14px;
  margin-right: 8px;
  white-space: nowrap;
}
.status-select {
  width: 120px;
  :deep(.el-input__wrapper) {
    height: 32px;
  }
}
.search-form :deep(.el-form-item) {
  margin-bottom: 0;
}
.product-info__title {
  color: #1f2937;
  font-weight: 600;
  font-size: 14px;
  text-align: left;
}
.product-info__title--link {
  color: var(--el-color-primary);
  cursor: pointer;
  &:hover {
    text-decoration: underline;
  }
}
.product-info__sub {
  color: #9ca3af;
  font-size: 13px;
  margin-top: 4px;
}
.selection-tip {
  color: #6b7280;
  font-size: 13px;
  display: inline-flex;
  align-items: center;
  margin-right: 8px;
}
.product-image {
  width: 56px;
  height: 56px;
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid #e5e7eb;
  cursor: pointer;
  transition: opacity 0.2s;
  &:hover {
    opacity: 0.8;
  }
}
.image-placeholder {
  width: 56px;
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: center;
  background-color: #f9fafb;
  color: #9ca3af;
  font-size: 13px;
  border-radius: 6px;
}

.category-selector-dialog {
  :deep(.el-dialog__body) {
    padding: 20px;
  }
}
.category-search-box {
  margin-bottom: 15px;
}
.category-tree {
  max-height: 400px;
  overflow-y: auto;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  padding: 10px;
  :deep(.el-tree-node__content) {
    height: 36px;
    &:hover {
      background-color: #f5f7fa;
    }
  }
  :deep(.el-tree-node.is-current > .el-tree-node__content) {
    background-color: #ecf5ff;
    color: #409eff;
  }
}
.custom-tree-node {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding-right: 8px;
}
.dialog-footer {
  text-align: right;
}

:deep(.el-dialog.product-dialog) {
  max-width: calc(100vw - 32px);
  .el-dialog__body {
    max-height: min(72vh, 780px);
    overflow-x: hidden;
    overflow-y: auto;
    padding-top: 16px;
  }
}

.product-attribute-selector-wrapper {
  display: flex;
  justify-content: flex-end;
  width: 100%;
}
.product-attribute-selector-inline {
  margin: 0;
  padding: 10px 15px;
  background-color: transparent;
  border-radius: 0;
  border: none;
  max-width: 100%;
  .attribute-form {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    :deep(.el-form-item) {
      margin-bottom: 0;
      margin-right: 0;
    }
  }
  .selected-attributes-pairs {
    margin-top: 8px;
    padding-top: 0;
    border-top: none;
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 8px;
  }
}
.attribute-suggestion {
  display: flex;
  justify-content: space-between;
  .attribute-name {
    align-items: center;
    font-size: 14px;
  }
}

.product-form {
  max-width: 100%;
  overflow-x: hidden;
  :deep(.el-input),
  :deep(.el-textarea) {
    width: 100%;
  }
  :deep(.el-form-item__content) {
    min-width: 0;
  }
  :deep(.el-row) {
    max-width: 100%;
  }

  .form-row {
    display: flex;
    gap: 16px;
  }
  .form-item-half {
    flex: 1;
  }
  .form-item-full {
    width: 100%;
  }
  .product-form-tabs {
    margin-top: 4px;
    &__hint {
      margin: 0 0 12px;
      font-size: 13px;
      color: #9ca3af;
    }
  }
  .desc-editor-item {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    :deep(.el-form-item__label) {
      width: auto !important;
      height: auto;
      justify-content: flex-start;
      line-height: 1.4;
      margin-bottom: 8px;
      padding-right: 0;
    }
    :deep(.el-form-item__content) {
      margin-left: 0 !important;
      width: 100%;
    }
  }
  .spec-editor-item {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    :deep(.el-form-item__label) {
      width: auto !important;
      height: auto;
      justify-content: flex-start;
      line-height: 1.4;
      margin-bottom: 8px;
      padding-right: 0;
    }
    :deep(.el-form-item__content) {
      margin-left: 0 !important;
      width: 100%;
    }
    :deep(.el-textarea__inner) {
      min-height: 360px !important;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace;
      line-height: 1.6;
    }
  }
  .variant-block {
    margin-bottom: 20px;
    padding: 12px 14px 4px;
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    &__header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
    }
    &__label {
      font-size: 14px;
      font-weight: 600;
      color: #374151;
    }
  }
  .variant-images-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
    .variant-image-item {
      display: flex;
      align-items: center;
      gap: 8px;
      .image-url-input {
        flex: 1;
      }
      .image-preview {
        width: 48px;
        height: 48px;
        border-radius: 4px;
        overflow: hidden;
        border: 1px solid #ddd;
        cursor: pointer;
        .preview-thumb {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        &:hover {
          opacity: 0.8;
        }
      }
      .upload-btn {
        flex-shrink: 0;
        :deep(.el-button) {
          padding: 8px;
        }
      }
      .remove-img-btn {
        flex-shrink: 0;
        width: 32px;
        height: 32px;
        font-weight: bold;
        font-size: 14px;
        background: linear-gradient(135deg, #ff6b7a 0%, #ef4444 100%) !important;
        margin-left: 2px;
        color: #ffffff;
      }
    }
    .add-img-btn {
      width: 32px;
      height: 32px;
      font-weight: bold;
      font-size: 14px;
      color: #ffffff;
    }
  }
  :deep(.el-form-item) {
    margin-bottom: 18px;
  }
  :deep(.el-input-number) {
    width: 100%;
  }
  :deep(.el-select) {
    width: 100%;
  }
}
.upload-btn-inline {
  display: inline-block;
  margin-left: 5px;
}
.dimensions-inline {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: nowrap;
  width: 100%;
  :deep(.el-input-number) {
    flex: 1;
    width: auto;
    min-width: 0;
  }
}
.dimension-separator {
  color: #9ca3af;
  font-size: 14px;
  flex-shrink: 0;
}

.custom-export-dialog {
  .export-field-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 8px;
  }
  .export-field-count {
    font-size: 13px;
    color: #6b7280;
  }
  .export-field-group {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 12px;
    max-height: 320px;
    overflow-y: auto;
  }
  :deep(.el-checkbox) {
    margin-right: 0;
    height: 32px;
  }
}
.import-dialog :deep(.el-dialog__body) {
  padding: 20px 24px;
}
.import-tips {
  margin-bottom: 20px;
  padding: 12px 16px;
  background-color: #f0f9ff;
  border-radius: 6px;
  border-left: 4px solid #3b82f6;
  p {
    margin: 4px 0;
    font-size: 13px;
    color: #475569;
  }
}
.upload-dropzone {
  margin: 20px 0;
  .dropzone-upload :deep(.el-upload-dragger) {
    padding: 36px 20px;
    border: 2px dashed #d1d5db;
    border-radius: 8px;
    background-color: #f9fafb;
    transition: all 0.3s ease;
    &:hover {
      border-color: #3b82f6;
      background-color: #eff6ff;
    }
  }
}
.dropzone-content {
  text-align: center;
}
.dropzone-icon {
  font-size: 24px;
  color: #3b82f6;
  margin-bottom: 16px;
}
.dropzone-text {
  font-size: 16px;
  color: #374151;
  margin-bottom: 8px;
  em {
    color: #3b82f6;
    font-style: normal;
    cursor: pointer;
    font-weight: 500;
  }
}
.dropzone-tip {
  font-size: 13px;
  color: #9ca3af;
}
.file-info {
  margin-top: 20px;
  padding: 12px 16px;
  background: #f9fafb;
  border-radius: 6px;
  display: flex;
  align-items: center;
  gap: 12px;
  border: 1px solid #e5e7eb;
  &__icon {
    width: 40px;
    height: 40px;
    background: #e0f2fe;
    border-radius: 6px;
    display: flex;
    align-items: center;
    justify-content: center;
    color: #0284c7;
    font-size: 24px;
  }
  &__content {
    flex: 1;
  }
  &__name {
    font-size: 14px;
    font-weight: 500;
  }
  &__size {
    font-size: 13px;
    color: #6b7280;
  }
}
:deep(.el-table__cell) {
  text-align: center;
}
</style>