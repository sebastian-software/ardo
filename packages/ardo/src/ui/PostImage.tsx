import type { ImgHTMLAttributes, ReactNode } from "react"
import type {
  ImageCropFamily,
  ImagePreset,
  ImageRendition,
  Post,
  PostImage,
} from "../publication/types"
import { useArdoPageData } from "../runtime/hooks"
import { joinClassNames } from "./classnames"
import * as styles from "./PostImage.css"

export type ArdoImageProps = ImgHTMLAttributes<HTMLImageElement> & {
  image?: PostImage
  preset?: ImagePreset
}

/** Select responsive AVIF compositions, with one JPEG for browsers needing a fallback. */
export function ArdoImage({
  image,
  preset,
  src,
  alt,
  loading = "lazy",
  decoding = "async",
  ...props
}: ArdoImageProps) {
  const page = useArdoPageData()
  const post = page?.frontmatter._ardoPost as Post | undefined
  const resolved = image ?? pageImage(src, post?.images, page?.images)
  if (resolved == null)
    return <img {...props} src={src} alt={alt} loading={loading} decoding={decoding} />
  return (
    <PreparedImage
      {...props}
      image={resolved}
      preset={preset}
      alt={alt}
      loading={loading}
      decoding={decoding}
    />
  )
}

function PreparedImage({
  image,
  preset,
  alt,
  loading,
  decoding,
  ...props
}: ArdoImageProps & { image: PostImage }) {
  const presentation = preset ?? image.preset
  const fallback = imageFamily(image, presentation.fallback)
  const rendition = image.fallback ?? lastRendition(fallback.renditions)
  const placeholder = fallback.placeholder
  const sources = imageSources(image, presentation)
  const picture = (
    <picture className={placeholder == null ? undefined : styles.finalPicture}>
      {sources?.map((source) => (
        <PictureSource
          key={`${source.media}-${source.composition}`}
          family={source.crop}
          media={source.media}
          sizes={props.sizes ?? source.sizes ?? presentation.sizes}
          type={source.type}
        />
      ))}
      {image.fallback != null && (
        <PictureSource
          family={fallback}
          sizes={props.sizes ?? presentation.sizes}
          type={fallback.type ?? "image/avif"}
        />
      )}
      <img
        {...props}
        {...(placeholder == null ? undefined : previewImageProps(props, loading))}
        src={rendition.src}
        srcSet={
          image.fallback == null ? (srcset(fallback.renditions) ?? props.srcSet) : props.srcSet
        }
        sizes={props.sizes ?? presentation.sizes}
        alt={alt ?? image.alt}
        width={rendition.width || props.width}
        height={rendition.height || props.height}
        loading={loading}
        decoding={decoding}
      />
    </picture>
  )
  if (placeholder == null) return picture
  return (
    <ImagePreviewFrame key={rendition.src} placeholder={placeholder} sources={sources}>
      {picture}
    </ImagePreviewFrame>
  )
}

type ImageSource = {
  media: string
  composition: string
  crop: ImageCropFamily
  type?: string
  sizes?: string
}

function imageFamily(image: PostImage, composition: string): ImageCropFamily {
  const family =
    image.families.find((entry) => entry.composition === "original") ??
    image.families.find((entry) => entry.composition === composition)
  if (family == null)
    throw new Error(
      `[ardo] Image preset requests unavailable composition ${composition}; framed images provide 16:10 and 4:3.`
    )
  return family
}

function imageSources(image: PostImage, preset: ImagePreset): ImageSource[] | undefined {
  return preset.sources?.map((source) => {
    const crop = imageFamily(image, source.composition)
    const type = crop.type ?? (image.fallback == null ? undefined : "image/avif")
    return { ...source, crop, type }
  })
}

function ImagePreviewFrame({
  placeholder,
  sources,
  children,
}: {
  placeholder: string
  sources?: ImageSource[]
  children: ReactNode
}) {
  return (
    <span className={styles.frame} data-ardo-image-preview="" ref={markCachedImageReady}>
      <picture className={styles.preview}>
        {sources?.map(({ media, composition, crop, type }) =>
          crop.placeholder == null ? null : (
            <source
              key={`${media}-${composition}`}
              media={media}
              type={type}
              srcSet={crop.placeholder}
            />
          )
        )}
        <img aria-hidden="true" className={styles.previewImage} src={placeholder} alt="" />
      </picture>
      {children}
    </span>
  )
}

function previewImageProps(
  props: ArdoImageProps,
  loading: ArdoImageProps["loading"]
): ArdoImageProps {
  return {
    className: joinClassNames(props.className, styles.finalImage),
    onLoad(event) {
      markImageReady(event.currentTarget, loading === "lazy" ? "fade" : "true")
      props.onLoad?.(event)
    },
    onError(event) {
      markImageReady(event.currentTarget, "true")
      props.onError?.(event)
    },
  }
}

function markCachedImageReady(frame: HTMLSpanElement | null): void {
  const image = frame?.querySelector<HTMLImageElement>(`img.${styles.finalImage}`)
  if (image?.complete) markImageReady(image, "true")
}

function markImageReady(image: HTMLImageElement, status: "true" | "fade"): void {
  const frame = image.closest<HTMLElement>("[data-ardo-image-preview]")
  if (frame != null) frame.dataset.imageReady ??= status
}

function PictureSource({
  family,
  media,
  sizes,
  type,
}: {
  family: ImageCropFamily
  media?: string
  sizes: string
  type?: string
}) {
  const candidate = lastRendition(family.renditions)
  return (
    <source
      type={type}
      media={media}
      srcSet={srcset(family.renditions)}
      sizes={sizes}
      width={candidate.width || undefined}
      height={candidate.height || undefined}
    />
  )
}

function srcset(renditions: ImageRendition[]): string | undefined {
  return renditions.some((entry) => entry.width === 0)
    ? undefined
    : renditions.map((entry) => `${entry.src} ${entry.width}w`).join(", ")
}

function lastRendition(renditions: ImageRendition[]): ImageRendition {
  const result = renditions.at(-1)
  if (result == null) throw new Error("[ardo] A responsive image needs at least one rendition.")
  return result
}

function pageImage(
  src: unknown,
  post?: Record<string, PostImage>,
  page?: Record<string, PostImage>
) {
  if (typeof src !== "string") return
  return post?.[src] ?? page?.[src]
}
