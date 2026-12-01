function canvasText(context, value, width) {
  const lines = [];
  for (const paragraph of value.split('\n')) {
    let line = '';
    for (const character of paragraph) {
      if (line && context.measureText(line + character).width > width) {
        lines.push(line);
        line = '';
      }
      line += character;
    }
    lines.push(line);
  }
  return lines;
}

async function downloadCard(card, colors, book) {
  const picture = document.createElement('canvas');
  picture.width = 900;
  picture.height = 1200;
  const context = picture.getContext('2d');
  if (!context) throw Error('Canvas unavailable');
  const fontFamily = '"Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif';
  const ink = '#17253a';
  const muted = '#4a586d';
  const margin = 53;
  const width = picture.width - margin * 2;
  const setFont = (size, weight) => { context.font = `${weight} ${size}px ${fontFamily}`; };
  const measure = (value, width, size, weight, lineHeight) => {
    setFont(size, weight);
    return canvasText(context, value, width).length * lineHeight;
  };
  const box = (left, top, w, h, color) => {
    context.fillStyle = color;
    context.fillRect(left, top, w, h);
  };
  const text = (value, x, y, w, size, weight, color, lineHeight) => {
    setFont(size, weight);
    context.fillStyle = color;
    const lines = canvasText(context, value, w);
    lines.forEach((line, i) => context.fillText(line, x, y + i * lineHeight));
    return y + lines.length * lineHeight;
  };

  if (document.fonts?.ready) await document.fonts.ready;
  const titleHeight = measure(card.title, width, 48, 800, 65);
  const diagramTitleHeight = measure(card.diagramTitle, width - 48, 27, 750, 37);
  const nodeHeights = card.nodes.map(([label, description]) =>
    Math.max(86, 25 + measure(label, width - 122, 23, 750, 27)
      + measure(description, width - 122, 20, 450, 22)));
  const diagramHeight = 40 + diagramTitleHeight + nodeHeights.reduce((sum, value) => sum + value + 16, 0);
  const actionHeight = measure(card.action, width - 46, 25, 650, 34) + 60;
  const source = [book && `《${book.title}》`, card.model, card.source].filter(Boolean).join(' · ');
  const sourceHeight = measure(source, width, 16, 450, 23);
  const fullHeight = 119 + titleHeight + 19 + diagramHeight + 22 + actionHeight + 19 + sourceHeight + 42;
  const scale = Math.min(1, picture.height / fullHeight);

  context.textBaseline = 'top';
  box(0, 0, picture.width, picture.height, '#fff');
  box(0, 0, picture.width, 17, colors.tone);
  context.translate(picture.width * (1 - scale) / 2, 0);
  context.scale(scale, scale);
  text(colors.name, margin, 63, width, 24, 750, colors.tone, 35);
  let y = text(card.title, margin, 119, width, 48, 800, ink, 65) + 19;

  box(margin, y, width, diagramHeight, colors.wash);
  text(card.diagramTitle, margin + 24, y + 19, width - 48, 27, 750, colors.tone, 37);
  let nodeY = y + 25 + diagramTitleHeight;
  for (const [index, [label, description]] of card.nodes.entries()) {
    const nodeHeight = nodeHeights[index];
    box(margin + 23, nodeY, width - 46, nodeHeight, '#fff');
    const centerX = margin + 57;
    const centerY = nodeY + nodeHeight / 2;
    context.beginPath();
    context.arc(centerX, centerY, 21, 0, Math.PI * 2);
    context.fillStyle = colors.tone;
    context.fill();
    context.textAlign = 'center';
    text(String(index + 1), centerX, centerY - 14, 32, 19, 750, '#fff', 25);
    context.textAlign = 'left';
    const labelEnd = text(label, margin + 96, nodeY + 10, width - 122, 23, 750, ink, 27);
    text(description, margin + 96, labelEnd, width - 122, 20, 450, muted, 22);
    if (card.layout !== 'compare' && index + 1 < card.nodes.length) {
      text('↓', centerX - 8, nodeY + nodeHeight, 22, 15, 750, colors.tone, 19);
    }
    nodeY += nodeHeight + 16;
  }
  y += diagramHeight + 22;
  box(margin, y, width, actionHeight, '#f2f4f8');
  box(margin, y, 4, actionHeight, colors.tone);
  text('现在可以这样做', margin + 21, y + 12, width - 42, 19, 800, colors.tone, 27);
  text(card.action, margin + 21, y + 44, width - 46, 25, 650, ink, 34);
  y += actionHeight + 19;
  text(source, margin, y, width, 16, 450, muted, 23);

  const anchor = document.createElement('a');
  anchor.download = card.id + '.png';
  anchor.href = picture.toDataURL('image/png');
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}
