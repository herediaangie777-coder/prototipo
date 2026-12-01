import { useEffect, useState } from 'react'
import { safeProductImageSource } from '@/data/productImages'

export { safeImageUrl } from '@/data/productImages'

interface ProductImageProps {
  src: unknown
  alt: string
  className?: string
}

export function ProductImage({ src, alt, className = '' }: ProductImageProps) {
  const imageUrl = safeProductImageSource(src)
  const [failed, setFailed] = useState(false)

  useEffect(() => setFailed(false), [imageUrl])

  return (
    <span className={`product-image ${className}`}>
      {imageUrl && !failed
        ? <img src={imageUrl} alt={alt} loading="lazy" onError={() => setFailed(true)} />
        : <span className="product-image-placeholder" role="img" aria-label={`${alt}: sin imagen`}>🍓</span>}
    </span>
  )
}
