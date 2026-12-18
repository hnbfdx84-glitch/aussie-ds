import {afterEach, describe, expect, it, vi} from 'vitest'
import {
  PRODUCT_IMAGE_MAX,
  PRODUCT_IMAGE_SUB_MAX,
  buildSkuImageSubmitPayload,
  createLocalProductImage,
  hasPendingProductImages,
  hydrateProductImages,
  moveListItem,
  revokeLocalProductImagePreviews,
  splitProductImageUrls,
} from './productImageDraft'

describe('productImageDraft', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('keeps first image as main and the rest as extras', () => {
    expect(PRODUCT_IMAGE_MAX).toBe(1 + PRODUCT_IMAGE_SUB_MAX)
    expect(PRODUCT_IMAGE_SUB_MAX).toBe(10)
    expect(PRODUCT_IMAGE_MAX).toBe(11)
  })

  it('hydrates existing main and extra images without uploading', () => {
    const items = hydrateProductImages('https://cdn/main.jpg', [
      'https://cdn/a.jpg',
      '',
      'https://cdn/main.jpg',
      'https://cdn/b.jpg',
    ])

    expect(items).toHaveLength(3)
    expect(items.every((item) => item.file === null && item.remoteUrl)).toBe(true)
    expect(splitProductImageUrls(items)).toEqual({
      imageUrl: 'https://cdn/main.jpg',
      subImages: ['https://cdn/a.jpg', 'https://cdn/b.jpg'],
    })
    expect(hasPendingProductImages(items)).toBe(false)
  })

  it('packs pending files with empty URL slots so they go out with SKU data', () => {
    const local = createLocalProductImage(
        new File(['x'], 'pending.jpg', {type: 'image/jpeg'}),
        'uid-1',
        'blob:http://local/1',
    )
    const items = [...hydrateProductImages('https://cdn/main.jpg', ['https://cdn/a.jpg']), local]

    expect(hasPendingProductImages(items)).toBe(true)
    expect(buildSkuImageSubmitPayload(items)).toEqual({
      imageUrl: 'https://cdn/main.jpg',
      subImages: ['https://cdn/a.jpg', ''],
      files: [local.file],
      fileIndexes: [2],
      urls: ['https://cdn/main.jpg', 'https://cdn/a.jpg'],
      urlIndexes: [0, 1],
    })
  })


  it('uses empty main URL when the first image is a local file', () => {
    const main = createLocalProductImage(
        new File(['m'], 'main.jpg', {type: 'image/jpeg'}),
        'uid-main',
        'blob:http://local/main',
    )
    const extra = createLocalProductImage(
        new File(['e'], 'extra.jpg', {type: 'image/jpeg'}),
        'uid-extra',
        'blob:http://local/extra',
    )

    expect(buildSkuImageSubmitPayload([main, extra])).toEqual({
      imageUrl: '',
      subImages: [''],
      files: [main.file, extra.file],
      fileIndexes: [0, 1],
      urls: [],
      urlIndexes: [],
    })
  })

  it('sends no files when every image already has a remote URL', () => {
    const items = hydrateProductImages('https://cdn/main.jpg', ['https://cdn/a.jpg'])
    expect(buildSkuImageSubmitPayload(items)).toEqual({
      imageUrl: 'https://cdn/main.jpg',
      subImages: ['https://cdn/a.jpg'],
      files: [],
      fileIndexes: [],
      urls: ['https://cdn/main.jpg', 'https://cdn/a.jpg'],
      urlIndexes: [0, 1],
    })
  })

  it('moves the 11th image to the front and shifts the others back one slot', () => {
    const images = Array.from({length: 11}, (_, index) => index + 1)

    expect(moveListItem(images, 10, 0)).toEqual([11, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(images).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('keeps relative order when an image moves backward or forward', () => {
    const images = ['a', 'b', 'c', 'd', 'e']

    expect(moveListItem(images, 0, 4)).toEqual(['b', 'c', 'd', 'e', 'a'])
    expect(moveListItem(images, 1, 3)).toEqual(['a', 'c', 'd', 'b', 'e'])
    expect(moveListItem(images, 3, 1)).toEqual(['a', 'd', 'b', 'c', 'e'])
  })

  it('returns the same list when the image does not change slot', () => {
    const images = ['a', 'b', 'c']

    expect(moveListItem(images, 1, 1)).toBe(images)
    expect(moveListItem(images, -1, 0)).toBe(images)
    expect(moveListItem(images, 0, 3)).toBe(images)
  })

  it('revokes local blob previews on cancel without attaching files', () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const items = [
      ...hydrateProductImages('https://cdn/main.jpg'),
      createLocalProductImage(
        new File(['x'], 'pending.jpg', {type: 'image/jpeg'}),
        'uid-3',
        'blob:http://local/3',
      ),
    ]

    revokeLocalProductImagePreviews(items)

    expect(revoke).toHaveBeenCalledTimes(1)
    expect(revoke).toHaveBeenCalledWith('blob:http://local/3')
    expect(buildSkuImageSubmitPayload(hydrateProductImages('https://cdn/main.jpg')).files).toEqual([])
  })
})
