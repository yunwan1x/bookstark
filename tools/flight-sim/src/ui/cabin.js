import interior from '../../assets/interior.webp'

// Apertures in the shell leave the live exterior visible through the glass.
export function cabinOverview(canvas) {
  const image=new Image()
  image.src=interior
  const ready=image.decode().then(draw)
  const c=canvas.getContext('2d')
  const apertures=[
    [[71,138],[787,162],[799,318],[585,323],[533,348],[305,356],[271,361],[251,371],[194,410]],
    [[868,163],[1542,145],[1449,405],[1372,355],[1127,349],[1087,322],[851,318]],
    [[0,320],[54,403],[0,416]],[[1672,275],[1597,403],[1672,422]]
  ]
  function draw() {
    c.clearRect(0,0,1672,941)
    c.save()
    c.beginPath()
    c.rect(0,0,1672,941)
    for(const [start,...pane] of apertures){
      c.moveTo(...start)
      for(const point of pane)c.lineTo(...point)
      c.closePath()
    }
    c.clip('evenodd')
    c.drawImage(image,0,0,1672,941)
    c.restore()
  }
  return {ready}
}
