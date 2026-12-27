import { maxPhotos } from '../content/images';
import { cover, detectDetails, encodePhoto, readPhoto, type Box } from './redact';

type Point = { x: number; y: number };
type Mode = 'crop' | 'cover' | 'preview';

export function showPhotos(list: HTMLElement, photos: string[], onRemove?: (index: number) => void) {
  list.replaceChildren();
  photos.forEach((photo, index) => {
    const item = document.createElement('div');
    const image = document.createElement('img');
    image.src = 'data:image/jpeg;base64,' + photo;
    image.alt = 'Redacted photo ' + (index + 1);
    item.append(image);
    if (onRemove) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'back';
      remove.textContent = 'Remove photo ' + (index + 1);
      remove.addEventListener('click', () => onRemove(index));
      item.append(remove);
    }
    list.append(item);
  });
}

export function createPhotoEditor(onBusy: (open: boolean) => void) {
  const root = document.querySelector<HTMLElement>('#photos')!;
  const get = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#' + id)!;
  const picker = root.querySelector<HTMLLabelElement>('.photoPicker')!;
  const fileInput = picker.querySelector('input')!;
  const editor = get('editor');
  const title = get('editorTitle');
  const stage = root.querySelector('canvas')!;
  const ctx = stage.getContext('2d', { alpha: false })!;
  const image = get<HTMLImageElement>('preview');
  const next = get<HTMLButtonElement>('photoNext');
  const undo = get<HTMLButtonElement>('undoMask');
  const edit = get<HTMLButtonElement>('editPhoto');
  const confirm = get('confirmPhoto');
  const checked = confirm.querySelector('input')!;
  const status = get('photoStatus');
  const photos: string[] = [];
  let source: HTMLCanvasElement | undefined;
  let mode: Mode = 'crop';
  let selection: Box | undefined;
  let masks: Box[] = [];
  let automatic: Box[] = [];
  let start: Point | undefined;
  let pending: Box | undefined;
  let candidate = '';
  let generation = 0;
  let processing = false;

  function updateGallery() {
    showPhotos(get('photoList'), photos, index => {
      photos.splice(index, 1);
      updateGallery();
    });
    picker.hidden = photos.length >= maxPhotos || !editor.hidden || processing;
    get('photoCount').textContent = photos.length
      ? photos.length + ' of ' + maxPhotos + ' photos ready. Only these previews will be included.'
      : 'Up to ' + maxPhotos + ' photos, 20 MB each. JPEG, PNG, WebP or supported HEIC files.';
  }

  function close() {
    generation++;
    processing = false;
    source = undefined;
    selection = pending = undefined;
    start = undefined;
    automatic = [];
    masks = [];
    candidate = '';
    stage.width = stage.height = 1;
    image.removeAttribute('src');
    checked.checked = false;
    status.textContent = '';
    editor.hidden = true;
    onBusy(false);
    updateGallery();
    if (!picker.hidden) fileInput.focus();
  }

  function draw() {
    if (!source || mode === 'preview') return;
    if (mode === 'crop') {
      ctx.drawImage(source, 0, 0);
      ctx.fillStyle = 'rgba(0,0,0,.62)';
      ctx.fillRect(0, 0, stage.width, stage.height);
      if (selection) {
        const { x, y, width, height } = selection;
        ctx.drawImage(source, x, y, width, height, x, y, width, height);
        ctx.strokeStyle = 'white';
        ctx.lineWidth = Math.max(2, stage.width / 260);
        ctx.strokeRect(x, y, width, height);
      }
      next.disabled = !selection || selection.width < 12 || selection.height < 12;
    } else if (selection) {
      const { x, y, width, height } = selection;
      ctx.drawImage(source, x, y, width, height, 0, 0, width, height);
      for (const box of [...automatic, ...masks, ...(pending ? [pending] : [])]) {
        cover(ctx, { ...box, x: box.x - x, y: box.y - y });
      }
      undo.hidden = masks.length === 0;
      const fullImage = selection.width === source.width && selection.height === source.height;
      const needsRedaction = fullImage && !masks.length && !automatic.length;
      next.disabled = processing || !!start || needsRedaction;
      if (needsRedaction) {
        get('photoHint').textContent = 'Cover a private detail or select a smaller area before continuing.';
      } else {
        get('photoHint').textContent = automatic.length
          ? 'Some faces or codes were covered automatically. Check for anything missed.'
          : 'Automatic checks can miss details. Check the whole selection yourself.';
      }
    }
  }

  function changeMode(value: Mode) {
    if (!source) return;
    mode = value;
    start = pending = undefined;
    status.textContent = '';
    stage.hidden = mode === 'preview';
    image.hidden = mode !== 'preview';
    confirm.hidden = edit.hidden = mode !== 'preview';
    get('recrop').hidden = mode !== 'cover';
    checked.checked = false;
    undo.hidden = true;
    if (mode === 'crop') {
      title.textContent = 'Select what to share';
      get('instructions').textContent = 'Drag a rectangle around the evidence. Everything outside it will be discarded.';
      get('photoHint').textContent = 'For a receipt, select just the fee. For a scale, select the display.';
      next.textContent = 'Keep selection';
      stage.width = source.width;
      stage.height = source.height;
    } else if (mode === 'cover' && selection) {
      title.textContent = 'Cover private details';
      get('instructions').textContent = 'Drag over any details to hide them with solid black. Cover names, numbers, barcodes and faces.';
      next.textContent = 'Preview photo';
      stage.width = selection.width;
      stage.height = selection.height;
    } else {
      title.textContent = 'Check the final photo';
      get('instructions').textContent = 'This is the exact copy that will be sent. Check it closely before adding it.';
      get('photoHint').textContent = 'The copy has no original filename or camera metadata.';
      next.textContent = 'Add redacted photo';
      next.disabled = true;
    }
    draw();
    title.focus();
  }

  function point(event: PointerEvent): Point {
    const rect = stage.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(stage.width, Math.round((event.clientX - rect.left) * stage.width / rect.width))),
      y: Math.max(0, Math.min(stage.height, Math.round((event.clientY - rect.top) * stage.height / rect.height))),
    };
  }

  function drag(end: Point) {
    if (!start || (!selection && mode === 'cover')) return;
    const box = {
      x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
      width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
    };
    if (mode === 'crop') selection = box;
    else if (selection) pending = { ...box, x: box.x + selection.x, y: box.y + selection.y };
    draw();
  }

  stage.addEventListener('pointerdown', event => {
    if (!event.isPrimary || processing) return;
    stage.setPointerCapture(event.pointerId);
    start = point(event);
    drag(start);
  });
  stage.addEventListener('pointermove', event => {
    if (event.isPrimary && start) drag(point(event));
  });
  stage.addEventListener('pointerup', event => {
    if (!event.isPrimary || !start) return;
    drag(point(event));
    if (pending && pending.width && pending.height) masks.push(pending);
    start = pending = undefined;
    draw();
  });
  stage.addEventListener('pointercancel', () => {
    start = pending = undefined;
    draw();
  });
  stage.addEventListener('keydown', event => {
    if (processing || !event.key.startsWith('Arrow')) return;
    event.preventDefault();
    const amount = Math.max(1, Math.round(stage.width / 100));
    const dx = event.key === 'ArrowLeft' ? -amount : event.key === 'ArrowRight' ? amount : 0;
    const dy = event.key === 'ArrowUp' ? -amount : event.key === 'ArrowDown' ? amount : 0;
    const origin = mode === 'crop' ? { x: 0, y: 0 } : selection!;
    const box = mode === 'crop' ? selection : masks.at(-1);
    if (!box) {
      const initial = { x: origin.x, y: origin.y, width: Math.round(stage.width / 2), height: Math.round(stage.height / 2) };
      if (mode === 'crop') selection = initial;
      else masks.push(initial);
    } else if (event.shiftKey) {
      box.width = Math.max(1, Math.min(stage.width + origin.x - box.x, box.width + dx));
      box.height = Math.max(1, Math.min(stage.height + origin.y - box.y, box.height + dy));
    } else {
      box.x = Math.max(origin.x, Math.min(origin.x + stage.width - box.width, box.x + dx));
      box.y = Math.max(origin.y, Math.min(origin.y + stage.height - box.height, box.y + dy));
    }
    draw();
  });

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file || processing || photos.length >= maxPhotos) return;
    const job = ++generation;
    onBusy(true);
    processing = true;
    picker.hidden = true;
    status.textContent = 'Checking this photo on your device…';
    try {
      const photo = await readPhoto(file);
      const detected = await detectDetails(photo);
      if (job !== generation) return;
      source = photo;
      automatic = detected;
      processing = false;
      editor.hidden = false;
      changeMode('crop');
    } catch {
      if (job !== generation) return;
      close();
      status.textContent = 'This photo could not be opened. Try a JPEG, PNG or WebP under 20 MB.';
    }
  });

  next.addEventListener('click', async () => {
    if (!source || !selection || processing || start || next.disabled) return;
    if (mode === 'crop') {
      changeMode('cover');
      return;
    }
    if (mode === 'preview') {
      if (!checked.checked || !candidate || photos.length >= maxPhotos) return;
      photos.push(candidate);
      close();
      return;
    }
    const job = generation;
    processing = true;
    next.disabled = undo.disabled = true;
    try {
      const photo = await encodePhoto(source, selection, [...automatic, ...masks]);
      if (job !== generation) return;
      image.src = 'data:image/jpeg;base64,' + photo;
      await image.decode();
      if (job !== generation) return;
      candidate = photo;
      changeMode('preview');
    } catch {
      if (job === generation) status.textContent = 'Could not prepare a safe copy. Cancel and try a smaller selection or a different image.';
    } finally {
      if (job === generation) {
        processing = undo.disabled = false;
        draw();
      }
    }
  });
  checked.addEventListener('change', () => { next.disabled = !checked.checked; });
  undo.addEventListener('click', () => { masks.pop(); draw(); });
  get('recrop').addEventListener('click', () => {
    masks = [];
    selection = undefined;
    changeMode('crop');
  });
  edit.addEventListener('click', () => {
    candidate = '';
    image.removeAttribute('src');
    changeMode('cover');
  });
  get('cancelPhoto').addEventListener('click', close);
  return {
    photos,
    clear() {
      photos.length = 0;
      close();
    },
  };
}
