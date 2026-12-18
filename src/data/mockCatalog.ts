import type { CategoryItem, ProductSummary } from '@/types/catalog'

export function getMockCategories(t: (key: string) => string): CategoryItem[] {
  return [
    {
      id: '1',
      slug: 'electronics',
      name: t('mockCatalog.categoryElectronics'),
      nameEn: 'Electronics',
      imageUrl: 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=400',
    },
    {
      id: '2',
      slug: 'fashion',
      name: t('mockCatalog.categoryFashion'),
      nameEn: 'Fashion & Accessories',
      imageUrl: 'https://images.unsplash.com/photo-1445205170230-053b83016050?w=400',
    },
    {
      id: '3',
      slug: 'home',
      name: t('mockCatalog.categoryHome'),
      nameEn: 'Home & Garden',
      imageUrl: 'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?w=400',
    },
    {
      id: '4',
      slug: 'sports',
      name: t('mockCatalog.categorySports'),
      nameEn: 'Sports & Fitness',
      imageUrl: 'https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=400',
    },
    {
      id: '5',
      slug: 'beauty',
      name: t('mockCatalog.categoryBeauty'),
      nameEn: 'Beauty & Health',
      imageUrl: 'https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=400',
    },
    {
      id: '6',
      slug: 'toys',
      name: t('mockCatalog.categoryToys'),
      nameEn: 'Toys & Kids',
      imageUrl: 'https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400',
    },
  ]
}

export function getMockTopRanking(t: (key: string) => string): ProductSummary[] {
  return [
    {
      id: '1',
      name: t('mockCatalog.productHeadphones'),
      rank: 1,
      imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=400',
    },
    {
      id: '2',
      name: t('mockCatalog.productSmartWatch'),
      rank: 2,
      imageUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=400',
    },
    {
      id: '3',
      name: t('mockCatalog.productSpeaker'),
      rank: 3,
      imageUrl: 'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400',
    },
    {
      id: '4',
      name: t('mockCatalog.productFitnessTracker'),
      rank: 4,
      imageUrl: 'https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?w=400',
    },
    {
      id: '5',
      name: t('mockCatalog.productRunningShoes'),
      rank: 5,
      imageUrl: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=400',
    },
    {
      id: '6',
      name: t('mockCatalog.productLuggage'),
      rank: 6,
      imageUrl: 'https://images.unsplash.com/photo-1565026057447-b90a8009c025?w=400',
    },
  ]
}