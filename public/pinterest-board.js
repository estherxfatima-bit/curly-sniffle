(function () {
  var q = new URLSearchParams(location.search)
  var link = q.get('board') || ''
  if (!/^https:\/\/www\.pinterest\.com\/[^/]+\/([^/]+\/)?$/.test(link)) return
  var wide = Math.min(1600, Math.max(260, parseInt(q.get('width'), 10) || 900))
  var a = document.createElement('a')
  a.href = link
  a.setAttribute('data-pin-do', link.split('/').length > 5 ? 'embedBoard' : 'embedUser')
  a.setAttribute('data-pin-board-width', wide)
  a.setAttribute('data-pin-scale-height', '260')
  a.setAttribute('data-pin-scale-width', wide < 500 ? '90' : '130')
  document.body.appendChild(a)
  function tell(state, height) { parent.postMessage({ from: 'pinterest-board', board: link, state: state, height: height || 0 }, '*') }
  var tries = 0
  var watch = setInterval(function () {
    var box = document.body.querySelector('span[class*="PIN_"]')
    if (box && box.offsetHeight > 60) { clearInterval(watch); tell('shown', box.offsetHeight) }
    else if (++tries > 40) { clearInterval(watch); tell('missing') }
  }, 250)
  var s = document.createElement('script')
  s.src = 'https://assets.pinterest.com/js/pinit.js'
  s.async = true
  s.onerror = function () { clearInterval(watch); tell('missing') }
  document.body.appendChild(s)
})()
