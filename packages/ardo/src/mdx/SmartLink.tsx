import type { AnchorHTMLAttributes } from "react"

import { ArdoLink } from "../runtime/page"
import { isExternalUrl } from "../shared/url"

/**
 * Apply Ardo's deployment base to internal links and use regular anchors
 * for external links.
 */
export function SmartLink({
  href,
  children,
  className,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement>) {
  const hrefValue = href ?? ""
  const hasHref = hrefValue !== ""
  const isExternal = isExternalUrl(hrefValue)
  const isAnchor = hrefValue.startsWith("#")

  if (isExternal) {
    return (
      <a href={href} className={className} target="_blank" rel="noopener noreferrer" {...props}>
        {children}
      </a>
    )
  }

  if (isAnchor || !hasHref) {
    return (
      <a href={href} className={className} {...props}>
        {children}
      </a>
    )
  }

  // Internal link: ArdoLink applies the site's base path
  return (
    <ArdoLink to={hrefValue} className={className} {...props}>
      {children}
    </ArdoLink>
  )
}
