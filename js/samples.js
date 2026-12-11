// おためし用のキャラ。プログラムで紙の上に絵を描き、写真と同じ取り込み処理に通す。

function paper(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, size, size);
  g.addColorStop(0, '#f6f3ec'); g.addColorStop(1, '#dedad2'); // 少し影のある紙
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  x.lineCap = 'round'; x.lineJoin = 'round';
  return [c, x];
}

function eyes(x, ax, bx, y, r) {
  for (const ex of [ax, bx]) {
    x.fillStyle = '#fff'; x.beginPath(); x.arc(ex, y, r, 0, 7); x.fill();
    x.strokeStyle = '#222'; x.lineWidth = 5; x.stroke();
    x.fillStyle = '#222'; x.beginPath(); x.arc(ex + 3, y + 3, r * 0.45, 0, 7); x.fill();
  }
}

function flame() {
  const [c, x] = paper(480);
  x.fillStyle = '#f2542d'; x.strokeStyle = '#7a1f0c'; x.lineWidth = 8;
  x.beginPath();
  x.moveTo(110, 400); x.lineTo(90, 250); x.lineTo(140, 290); x.lineTo(150, 150); x.lineTo(205, 240);
  x.lineTo(245, 70); x.lineTo(290, 235); x.lineTo(340, 160); x.lineTo(345, 290); x.lineTo(395, 245);
  x.lineTo(375, 400); x.closePath(); x.fill(); x.stroke();
  x.fillStyle = '#ffb347';
  x.beginPath(); x.moveTo(170, 385); x.lineTo(200, 300); x.lineTo(240, 250); x.lineTo(285, 300); x.lineTo(310, 385); x.closePath(); x.fill();
  eyes(x, 200, 285, 300, 22);
  x.strokeStyle = '#7a1f0c'; x.lineWidth = 7;
  x.beginPath(); x.moveTo(205, 350); x.lineTo(225, 365); x.lineTo(245, 350); x.lineTo(265, 365); x.lineTo(285, 350); x.stroke();
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(125 + i * 45, 400); x.lineTo(115 + i * 45, 435); x.stroke(); }
  return c;
}

function drop() {
  const [c, x] = paper(480);
  x.fillStyle = '#4aa8ee'; x.strokeStyle = '#17497a'; x.lineWidth = 9;
  x.beginPath(); x.moveTo(240, 60);
  x.bezierCurveTo(330, 190, 400, 250, 400, 320); x.bezierCurveTo(400, 420, 80, 420, 80, 320);
  x.bezierCurveTo(80, 250, 150, 190, 240, 60); x.fill(); x.stroke();
  x.fillStyle = '#bfe3ff'; x.beginPath(); x.ellipse(180, 250, 22, 38, 0.5, 0, 7); x.fill();
  eyes(x, 195, 285, 310, 20);
  x.strokeStyle = '#17497a'; x.lineWidth = 7; x.beginPath(); x.arc(240, 345, 28, 0.2, Math.PI - 0.2); x.stroke();
  return c;
}

function sprout() {
  const [c, x] = paper(480);
  x.strokeStyle = '#2c6e2f'; x.lineWidth = 12;
  x.beginPath(); x.moveTo(240, 250); x.lineTo(240, 370); x.stroke();           // からだ
  x.beginPath(); x.moveTo(240, 290); x.lineTo(160, 250); x.moveTo(240, 290); x.lineTo(330, 330); x.stroke(); // うで
  x.beginPath(); x.moveTo(240, 370); x.lineTo(185, 440); x.moveTo(240, 370); x.lineTo(290, 440); x.stroke(); // あし
  x.fillStyle = '#6cc04a'; x.lineWidth = 8;
  x.beginPath(); x.arc(240, 190, 62, 0, 7); x.fill(); x.stroke();              // あたま
  x.fillStyle = '#ffd23f';
  x.beginPath(); x.moveTo(240, 128); x.quadraticCurveTo(190, 60, 250, 40); x.quadraticCurveTo(290, 80, 240, 128); x.fill(); x.stroke(); // はっぱ
  eyes(x, 218, 264, 185, 13);
  x.strokeStyle = '#2c6e2f'; x.lineWidth = 6; x.beginPath(); x.arc(240, 212, 14, 0.2, Math.PI - 0.2); x.stroke();
  return c;
}

export const SAMPLES = [
  { name: 'ボーボ', draw: flame },
  { name: 'しずくん', draw: drop },
  { name: 'はっぱっぱ', draw: sprout },
];
