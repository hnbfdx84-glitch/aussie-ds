import type { AdminMenuNode, AdminPermissionNode } from '@/admin-console/api/auth'

export interface AdminAuthTreeNode {
  id: string
  label: string
  kind: 'catalog' | 'menu'
  menuId?: number
  permissions?: AdminPermissionNode[]
  children?: AdminAuthTreeNode[]
}

export function buildAdminAuthTree(nodes: AdminMenuNode[]): AdminAuthTreeNode[] {
  return nodes.map((node) => {
    const treeNode: AdminAuthTreeNode = {
      id: `menu-${node.id}`,
      label: node.name || '未命名菜单',
      kind: node.type === 'CATALOG' ? 'catalog' : 'menu',
      menuId: node.id,
      permissions: node.permissions?.map((permission) => ({ ...permission })),
    }

    if (node.children?.length) {
      treeNode.children = buildAdminAuthTree(node.children)
    }

    return treeNode
  })
}
