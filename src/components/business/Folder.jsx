import { useId } from 'react'
import { areaStyle } from '../../lib/business'
import { colourOf, patternOf } from '../../lib/folders'
import { useFolderCover } from '../../hooks/useFolderCover'

const BACK = 'M8 28Q8 13 23 13H82Q90 13 95 19L103 28Q107 33 114 33H217Q232 33 232 48V160Q232 175 217 175H23Q8 175 8 160Z'
const FRONT = 'M4 67Q3 53 17 53H223Q237 53 236 67L231 164Q230 178 216 178H24Q10 178 9 164Z'

// A business's folder, in a pattern or its own photo. It opens a little when pointed at.
export function FolderShape({ image, color }) {
  const id = useId()
  const cover = clip => (image
    ? <image href={image} x="0" y="8" width="240" height="174" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}${clip})`} />
    : <rect x="0" y="8" width="240" height="174" fill={color} clipPath={`url(#${id}${clip})`} />)
  return (
    <svg className="business-folder" viewBox="0 0 240 186" aria-hidden="true">
      <defs>
        <clipPath id={`${id}b`}><path d={BACK} /></clipPath>
        <clipPath id={`${id}f`}><path d={FRONT} /></clipPath>
        <linearGradient id={`${id}l`} x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".34" /><stop offset=".35" stopColor="#fff" stopOpacity=".04" /><stop offset="1" stopColor="#000" stopOpacity=".26" /></linearGradient>
      </defs>
      {cover('b')}
      <path d={BACK} fill="#160d08" opacity=".42" />
      <g className="sheets">
        <rect x="24" y="41" width="188" height="110" rx="5" fill="#e9e2da" transform="rotate(-1.2 120 90)" />
        <rect x="20" y="46" width="198" height="110" rx="5" fill="#fffdfa" />
        <path d="M34 60H120M34 70H168M34 80H150" stroke="#d8cfc6" strokeWidth="2.5" strokeLinecap="round" />
      </g>
      <g className="front">
        <path d={FRONT} fill="#1a100a" opacity=".3" transform="translate(0 -3)" />
        {cover('f')}
        <path d={FRONT} fill={`url(#${id}l)`} />
        <path d="M6 65Q6 55 17 55H223Q234 55 234 65" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.6" />
      </g>
    </svg>
  )
}

export default function Folder({ area }) {
  return <FolderShape image={useFolderCover(area)} color={colourOf(patternOf(area)) || areaStyle(area).swatch} />
}
