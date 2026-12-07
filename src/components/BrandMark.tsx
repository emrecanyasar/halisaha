/** Site logosu (geçici): yeşil daire ve üst üste binen iki açık yeşil karo */
export default function BrandMark({ height = 28, className = '' }: { height?: number; className?: string }) {
  return (
    <svg viewBox="0 0 62 32" height={height} width={(height * 62) / 32} className={`shrink-0 ${className}`} role="img" aria-label="Halısaha">
      <circle cx="16" cy="16" r="15" fill="#22c55e" />
      <polygon points="32,4 44,16 32,28 20,16" fill="#86efac" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
      <polygon points="45,4 57,16 45,28 33,16" fill="#dcfce7" stroke="#fff" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}
