(() => {
  const player = document.getElementById('player');
  const video = document.getElementById('video');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'world-fullscreen';
  button.title = '全屏';
  button.setAttribute('aria-label', '全屏');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg>';
  player.append(button);

  // Keep the native playback controls. Only substitute their fullscreen action
  // on phones, where a native video surface cannot be rotated by the page.
  function update() {
    const visible = isTVPhone() || player.hasAttribute('data-tv-landscape');
    button.hidden = !visible;
    if (visible) video.setAttribute('controlslist', 'nofullscreen');
    else video.removeAttribute('controlslist');
    button.querySelector('path').setAttribute('d', player.hasAttribute('data-tv-landscape')
      ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5' : 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5');
  }
  button.onclick = phoneFullscreen(player, button, update);
  window.addEventListener('resize', update);
  update();
})();
