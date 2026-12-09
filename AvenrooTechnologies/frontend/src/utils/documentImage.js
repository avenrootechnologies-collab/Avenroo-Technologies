const MAX_FILE_SIZE = 4 * 1024 * 1024;
const MAX_SOURCE_SIDE = 6000;
const MAX_SOURCE_PIXELS = 16_000_000;
const MAX_OUTPUT_SIDE = 1400;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const PNG_CHUNK = { IHDR: 0x49484452, acTL: 0x6163544c, IDAT: 0x49444154, IEND: 0x49454e44 };
const INVALID_IMAGE = "This image could not be read. Export it as a new PNG or JPEG and try again.";

function readPngDimensions(header) {
  if (header.byteLength < 33 || header.getUint32(8) !== 13 || header.getUint32(12) !== PNG_CHUNK.IHDR) {
    throw new Error(INVALID_IMAGE);
  }

  // Verify chunk boundaries and reject animated PNGs before sending the image to the decoder.
  let hasImageData = false;
  for (let offset = 33; offset + 12 <= header.byteLength;) {
    const length = header.getUint32(offset);
    const chunkType = header.getUint32(offset + 4);
    const next = offset + length + 12;
    if (next > header.byteLength) break;
    if (chunkType === PNG_CHUNK.acTL) throw new Error("Choose a still PNG or JPEG image.");
    if (chunkType === PNG_CHUNK.IDAT) hasImageData = true;
    if (chunkType === PNG_CHUNK.IEND && hasImageData && length === 0 && next === header.byteLength) {
      return { width: header.getUint32(16), height: header.getUint32(20) };
    }
    offset = next;
  }
  throw new Error(INVALID_IMAGE);
}

function readJpegDimensions(header) {
  if (header.byteLength < 4 || header.getUint16(header.byteLength - 2) !== 0xffd9) {
    throw new Error(INVALID_IMAGE);
  }

  for (let offset = 2; offset < header.byteLength;) {
    if (header.getUint8(offset) !== 0xff) break;
    while (offset < header.byteLength && header.getUint8(offset) === 0xff) offset += 1;
    if (offset + 3 > header.byteLength) break;

    const marker = header.getUint8(offset);
    if (marker === 0xda || marker === 0xd9) break; // Start of scan or end of image.
    offset += 1;
    const length = header.getUint16(offset);
    if (length < 2 || offset + length > header.byteLength) break;

    // Frame markers carry the primary image dimensions, including for progressive JPEGs.
    const isFrame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
    if (isFrame && length >= 8) {
      return { width: header.getUint16(offset + 5), height: header.getUint16(offset + 3) };
    }
    offset += length;
  }
  throw new Error(INVALID_IMAGE);
}

async function normalizeImage(bytes, mimeType) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(new Blob([bytes], { type: mimeType }));
  } catch {
    throw new Error(INVALID_IMAGE);
  }

  try {
    const scale = Math.min(1, MAX_OUTPUT_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error(INVALID_IMAGE);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

    // Only the newly encoded raster is shown or printed. The original metadata is discarded.
    const result = await new Promise((resolve) => canvas.toBlob(resolve, mimeType, 0.92));
    if (!result) throw new Error(INVALID_IMAGE);
    return result;
  } finally {
    bitmap.close();
  }
}

export async function prepareDocumentImage(file) {
  if (!file?.size || file.size > MAX_FILE_SIZE) {
    throw new Error("Choose a PNG or JPEG image no larger than 4 MB.");
  }

  let bytes;
  try {
    bytes = await file.arrayBuffer();
  } catch {
    throw new Error(INVALID_IMAGE);
  }
  const signature = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, PNG_SIGNATURE.length));
  const isPng = PNG_SIGNATURE.every((byte, index) => signature[index] === byte);
  const isJpeg = signature[0] === 0xff && signature[1] === 0xd8;
  if (!isPng && !isJpeg) throw new Error("Choose a PNG or JPEG image.");

  const header = new DataView(bytes);
  const { width, height } = isPng ? readPngDimensions(header) : readJpegDimensions(header);
  if (!width || !height) throw new Error(INVALID_IMAGE);
  if (width > MAX_SOURCE_SIDE || height > MAX_SOURCE_SIDE || width * height > MAX_SOURCE_PIXELS) {
    throw new Error("Choose an image no larger than 6,000 pixels on either side and 16 megapixels total.");
  }

  const image = await normalizeImage(bytes, isPng ? "image/png" : "image/jpeg");
  return { url: URL.createObjectURL(image), name: file.name };
}
