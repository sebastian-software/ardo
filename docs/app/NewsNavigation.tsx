import { getI18n } from "@palamedes/runtime"
import { publications } from "virtual:ardo/publication"
import { ArdoPostNavigation } from "ardo/ui"

/** The news posts in the mobile menu. Only news pages load it, with the publication data. */
export default function NewsNavigation() {
  return <ArdoPostNavigation publication={publications[getI18n().locale]} />
}
