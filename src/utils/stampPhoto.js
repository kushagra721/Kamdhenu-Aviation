import { placeFrom, stampTime, latLine, lngLine } from '../kamdhenu/components/punchStamp.js';

/**
 * Burns the place, coordinates and moment into an attendance photo before it is
 * uploaded — the GPS-camera convention the product was specified against.
 *
 * WHY BURN IT IN rather than keep the overlay the result dialog already draws:
 * the overlay is a rendering, and it exists only on the screen of the person
 * who took the picture. What ends up in the record — what a supervisor opens
 * three months later, or an auditor is shown — is the JPEG. An attendance photo
 * is evidence, and evidence that carries its own where-and-when travels; a
 * separate row in a table does not survive being forwarded.
 *
 * NO MAP THUMBNAIL, deliberately. The on-screen card can afford OpenStreetMap's
 * static renderer because a failed tile just falls back to a pin. Here a remote
 * image would TAINT THE CANVAS, and a tainted canvas makes `toBlob` throw a
 * SecurityError — i.e. a network hiccup would cost the punch its photo
 * entirely. The same trap the image editor hit with GIPHY stickers, which is
 * why those are proxied. A drawn pin needs no network and cannot fail.
 *
 * EVERY failure returns the ORIGINAL file. A stamp is an improvement to the
 * evidence, never a precondition for it.
 */

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('could not decode the capture'));
    };
    img.src = url;
  });

const toBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('canvas produced no blob'))), type, quality);
  });

/** A map pin, drawn rather than fetched. */
const drawPin = (ctx, x, y, size) => {
  const r = size * 0.3;
  ctx.save();
  ctx.fillStyle = '#E03B3B';
  ctx.beginPath();
  ctx.arc(x, y + r, r, Math.PI, 0);
  ctx.lineTo(x, y + size);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y + r, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export const stampPhoto = async (file, { lat, lng, address, at } = {}) => {
  if (!file) return file;
  try {
    const img = await loadImage(file);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return file;

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, w, h);

    // Every measurement is a fraction of the image, so the stamp is legible at
    // any capture size instead of tuned to one device.
    const unit = Math.min(w, h);
    const pad = Math.round(unit * 0.035);
    const title = Math.round(unit * 0.055);
    const body = Math.round(unit * 0.042);
    const gap = Math.round(body * 0.42);

    const lines = [
      { text: placeFrom(address), size: title, weight: 700 },
      { text: address || null, size: body, weight: 400 },
      { text: latLine(lat), size: body, weight: 400 },
      { text: lngLine(lng), size: body, weight: 400 },
      { text: stampTime(at || new Date()), size: body, weight: 400 },
    ].filter((l) => l.text);

    // With no fix at all there is nothing worth printing over the photo — say
    // so in one line rather than stamping an empty panel.
    if (lines.length === 0) {
      lines.push({ text: stampTime(at || new Date()), size: body, weight: 400 });
      lines.push({ text: 'Location not available', size: body, weight: 400 });
    }

    const textH = lines.reduce((s, l) => s + l.size + gap, -gap);
    const panelH = textH + pad * 2;
    const panelY = h - panelH;
    const pin = Math.round(unit * 0.11);
    const textX = pad + pin + pad;

    // A dark band rather than a fully transparent overlay: white text on an
    // arbitrary photograph is unreadable about half the time.
    const grad = ctx.createLinearGradient(0, panelY - panelH * 0.35, 0, h);
    grad.addColorStop(0, 'rgba(6, 10, 20, 0)');
    grad.addColorStop(0.35, 'rgba(6, 10, 20, 0.62)');
    grad.addColorStop(1, 'rgba(6, 10, 20, 0.82)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, panelY - panelH * 0.35, w, panelH * 1.35);

    drawPin(ctx, pad + pin / 2, panelY + pad, pin);

    ctx.textBaseline = 'top';
    ctx.fillStyle = '#FFFFFF';
    // A soft shadow so the text survives a light patch the gradient did not
    // fully cover — cheaper and more robust than measuring the photo.
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.round(unit * 0.012);

    let y = panelY + pad;
    for (const line of lines) {
      ctx.font = `${line.weight} ${line.size}px "Segoe UI", Roboto, Arial, sans-serif`;
      ctx.fillStyle = line.weight === 700 ? '#FFFFFF' : 'rgba(255,255,255,0.92)';
      // Clip rather than overflow: an address longer than the frame would
      // otherwise run off the right edge and read as a corrupted image.
      let text = line.text;
      const maxW = w - textX - pad;
      if (ctx.measureText(text).width > maxW) {
        while (text.length > 1 && ctx.measureText(`${text}…`).width > maxW) text = text.slice(0, -1);
        text = `${text}…`;
      }
      ctx.fillText(text, textX, y);
      y += line.size + gap;
    }

    const blob = await toBlob(canvas, 'image/jpeg', 0.9);
    const name = (file.name || 'attendance.jpg').replace(/\.[^.]+$/, '') || 'attendance';
    return new File([blob], `${name}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  }
};
