// The picture on the front of each business. Drawn in that business's own
// colour, so it works in light and dark. Hovering its card switches the lights on.
const Win = ({ x, y, w = 15, h = 22, lit }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} className={lit ? 'sc-lit' : 'sc-glass'} />
    {!lit && <rect x={x} y={y} width={w} height={h} className="sc-lit sc-later" />}
    <path d={`M${x} ${y + h / 2}h${w}M${x + w / 2} ${y}v${h}`} className="sc-bar" />
  </g>
)

function Home() {
  const house = (x, h, wall, lit, door) => (
    <g key={x}>
      <rect x={x} y={150 - h} width="74" height={h} className={wall} />
      <rect x={x - 2} y={146 - h} width="78" height="6" className="sc-deep" />
      <rect x={x + 54} y={130 - h} width="10" height="17" className={wall} /><rect x={x + 52} y={128 - h} width="14" height="4" className="sc-deep" />
      {[0, 1].map(r => [10, 30, 50].map(c => <Win key={`${r}${c}`} x={x + c} y={160 - h + r * 33} lit={lit.includes(r * 3 + c / 20 - 0.5)} />))}
      <path d={`M${x + 11} 150v-26a11 11 0 0 1 22 0v26z`} className={door} /><circle cx={x + 28} cy="136" r="1.6" className="sc-light" />
      <rect x={x + 7} y="147" width="30" height="4" className="sc-light" />
      <Win x={x + 44} y={121} w={20} h={20} lit={lit.includes(9)} />
    </g>
  )
  return <>{house(36, 104, 'sc-mid', [1], 'sc-deep')}{house(110, 118, 'sc-main', [3, 9], 'sc-lit')}{house(184, 104, 'sc-mid', [2], 'sc-deep')}{house(258, 112, 'sc-soft', [0], 'sc-main')}</>
}

function Clean() {
  return <>
    <rect x="62" y="22" width="150" height="112" rx="3" className="sc-deep" /><rect x="70" y="30" width="134" height="96" className="sc-soft" />
    <path d="M70 30h78l-34 96H70z" className="sc-light" /><path d="M84 44l-8 30M98 44l-14 48" className="sc-line" />
    <rect x="54" y="132" width="166" height="8" rx="2" className="sc-main" />
    <g transform="rotate(20 150 66)"><rect x="124" y="60" width="52" height="8" rx="2" className="sc-deep" /><rect x="146" y="68" width="8" height="46" rx="3" className="sc-main" /></g>
    <path d="M246 104h58l-7 46h-44z" className="sc-main" /><path d="M250 104c0-34 50-34 50 0" className="sc-line sc-line-deep" /><ellipse cx="275" cy="104" rx="29" ry="6" className="sc-light" />
    <circle cx="262" cy="97" r="9" className="sc-light" /><circle cx="277" cy="92" r="12" className="sc-light" /><circle cx="291" cy="98" r="8" className="sc-light" />
    <g className="sc-rise"><circle cx="258" cy="62" r="6" className="sc-bubble" /><circle cx="284" cy="46" r="9" className="sc-bubble" /><circle cx="304" cy="70" r="4.5" className="sc-bubble" /><circle cx="236" cy="38" r="4" className="sc-bubble" /></g>
  </>
}

function Money() {
  const pile = (x, n, cls) => Array.from({ length: n }, (_, i) => <g key={i}><rect x={x} y={142 - i * 10} width="44" height="9" rx="4.5" className={cls} /><path d={`M${x + 12} ${144 - i * 10}v5m7-5v5m7-5v5m7-5v5`} className="sc-bar" /></g>)
  return <>
    <path d="M52 24h84v126l-10.500-7-10.500 7-10.500-7-10.500 7-10.500-7-10.500 7-10.500-7-10.500 7z" className="sc-light" />
    <path d="M66 44h40M66 58h56M66 72h48M66 86h56M66 104h28" className="sc-line" /><rect x="100" y="98" width="24" height="12" rx="2" className="sc-main" />
    {pile(168, 5, 'sc-mid')}{pile(218, 8, 'sc-main')}{pile(268, 11, 'sc-mid')}
    <g className="sc-rise"><circle cx="290" cy="22" r="12" className="sc-lit" /><circle cx="290" cy="22" r="7" className="sc-line sc-line-deep" /></g>
  </>
}

function Shop() {
  return <>
    <rect x="70" y="34" width="220" height="116" className="sc-mid" /><rect x="70" y="26" width="220" height="24" className="sc-deep" />
    {[0, 1, 2, 3, 4, 5, 6, 7].map(i => <path key={i} d={`M${62 + i * 29.5} 50h29.500v18a14.750 12 0 0 1-29.500 0z`} className={i % 2 ? 'sc-light' : 'sc-main'} />)}
    <rect x="86" y="86" width="112" height="50" className="sc-glass" /><rect x="86" y="86" width="112" height="50" className="sc-lit sc-later" /><path d="M142 86v50" className="sc-bar" />
    <rect x="216" y="84" width="52" height="66" className="sc-deep" /><rect x="223" y="92" width="38" height="34" className="sc-lit" /><circle cx="224" cy="136" r="2" className="sc-light" />
    <path d="M100 136v-16h14v16zM150 136v-22h20v22z" className="sc-main" />
  </>
}

function Studio() {
  return <>
    <path d="M196 20l96-6v136h-96z" className="sc-soft" />
    <path d="M150 88l-26 62M150 88l26 62M150 88v62" className="sc-line sc-line-deep" />
    <rect x="112" y="50" width="76" height="46" rx="5" className="sc-main" /><rect x="128" y="40" width="26" height="12" rx="2" className="sc-deep" /><circle cx="154" cy="73" r="16" className="sc-deep" /><circle cx="154" cy="73" r="9" className="sc-glass" />
    <path d="M64 58v92M48 150h32" className="sc-line sc-line-deep" /><path d="M40 30h40l10 32H30z" className="sc-deep" /><path d="M32 62h56l-2 6H34z" className="sc-lit" /><path d="M34 68l-22 82h96l-22-82z" className="sc-lit sc-beam sc-later" />
    <path d="M232 150v-44h28v44" className="sc-line sc-line-deep" /><rect x="226" y="98" width="40" height="8" rx="2" className="sc-main" />
  </>
}

function Van() {
  return <>
    <path d="M60 52h138v84H60z" className="sc-main" /><path d="M198 70h42l36 34v32h-78z" className="sc-mid" /><path d="M208 80h28l24 24h-52z" className="sc-glass" />
    <rect x="80" y="72" width="70" height="28" rx="3" className="sc-light" /><path d="M90 86h50" className="sc-line" /><rect x="268" y="112" width="8" height="10" className="sc-lit" />
    <path d="M276 112l60-10v34l-60-14z" className="sc-lit sc-beam sc-later" />
    {[98, 236].map(x => <g key={x}><circle cx={x} cy="138" r="16" className="sc-deep" /><circle cx={x} cy="138" r="6" className="sc-light" /></g>)}
  </>
}

const SCENES = { home: Home, clean: Clean, money: Money, shop: Shop, studio: Studio, van: Van }
const FOCUS = { home: 147, clean: 146, money: 242, shop: 214, studio: 150, van: 170 } // what to keep when there's only a narrow strip

// narrow = a tall slot beside text. grounded = things stand on the bottom edge, with no floor drawn.
export default function Scene({ name, color, narrow, grounded }) {
  const Picture = SCENES[name] || Shop
  const h = grounded ? 150 : 166
  return (
    <svg className="business-scene" viewBox={narrow ? `${(FOCUS[name] || 180) - 65} 0 130 ${h}` : `0 0 360 ${h}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true" style={{ '--c': color }}>
      <rect x="-400" y="-400" width="1200" height="1000" className="sc-sky" />{!grounded && <rect x="-400" y="150" width="1200" height="16" className="sc-soft" />}<Picture />
    </svg>
  )
}
