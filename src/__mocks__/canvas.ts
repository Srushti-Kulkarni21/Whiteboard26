/**
 * Stub for the native `canvas` npm package.
 * Konva's Node entrypoint requires it; this prevents the import from throwing
 * in jsdom where there is no native canvas binding.
 */

class CanvasStub {
  getContext() {
    return null
  }
  toDataURL() {
    return ''
  }
  toBuffer() {
    return new Uint8Array(0)
  }
}

class ImageDataStub {
  data = new Uint8ClampedArray(0)
  width = 0
  height = 0
}

export const Canvas = CanvasStub
export const Image = class {}
export const ImageData = ImageDataStub
export const DOMMatrix = class {}
export const createCanvas = () => new CanvasStub()
export const loadImage = () => Promise.resolve(new (class {})())

export default {
  Canvas: CanvasStub,
  Image: class {},
  ImageData: ImageDataStub,
  DOMMatrix: class {},
  createCanvas,
  loadImage,
}
