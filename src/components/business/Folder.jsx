import { useId } from 'react'
import { areaStyle } from '../../lib/business'
import { colourOf, patternOf } from '../../lib/folders'
import { useFolderCover } from '../../hooks/useFolderCover'

const BACK = 'M8 28Q8 13 23 13H82Q90 13 95 19L103 28Q107 33 114 33H217Q232 33 232 48V160Q232 175 217 175H23Q8 175 8 160Z'
const FRONT = 'M8 66Q8 52 22 52H218Q232 52 232 66V161Q232 175 217 175H23Q8 175 8 161Z'

// A business's folder: two flat shapes, in a plain colour, a pattern or its own photo.
export function FolderShape({ image, color }) {
  const id = useId()
  const cover = (part, path) => (image
    ? <><clipPath id={id + part}><path d={path} /></clipPath><image href={image} x="0" y="8" width="240" height="174" preserveAspectRatio="xMidYMid slice" clipPath={`url(#${id}${part})`} /></>
    : <path d={path} fill={color} />)
  return (
    <svg className="business-folder" viewBox="0 8 240 172" aria-hidden="true">
      {cover('b', BACK)}
      <path d={BACK} fill="#2d1c12" opacity=".24" />
      <g className="front">{cover('f', FRONT)}</g>
    </svg>
  )
}

export default function Folder({ area }) {
  return <FolderShape image={useFolderCover(area)} color={colourOf(patternOf(area)) || areaStyle(area).swatch} />
}
