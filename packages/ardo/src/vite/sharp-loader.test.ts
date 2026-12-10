import { afterEach, describe, expect, it, vi } from "vitest"

afterEach(() => {
  vi.doUnmock("sharp")
  vi.resetModules()
})

describe("loadSharp", () => {
  it("doesn't load sharp until an image is processed", async () => {
    const loaded = vi.fn()
    vi.resetModules()
    vi.doMock("sharp", async (importOriginal) => {
      loaded()
      return importOriginal()
    })

    await import("./page-images")
    await import("./image-pipeline")
    await import("./publication-images")
    expect(loaded).not.toHaveBeenCalled()

    const { readRaster } = await import("./image-raster")
    const { loadSharp } = await import("./sharp-loader")
    const sharp = await loadSharp()
    const png = await sharp({
      create: { width: 2, height: 2, channels: 3, background: "red" },
    })
      .png()
      .toBuffer()
    await expect(readRaster(png)).resolves.toMatchObject({ info: { width: 2, height: 2 } })
    expect(loaded).toHaveBeenCalledOnce()
  })

  it("explains a missing sharp package and retries on the next call", async () => {
    vi.resetModules()
    vi.doMock("sharp", () => {
      throw new Error("Cannot find module 'sharp'")
    })
    const { loadSharp } = await import("./sharp-loader")

    await expect(loadSharp()).rejects.toThrow(
      '[ardo] Image processing needs the "sharp" package, which could not be loaded:'
    )
    vi.doUnmock("sharp")
    await expect(loadSharp()).resolves.toBeTypeOf("function")
  })
})
