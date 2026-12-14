import type { CollectionData } from "ardo/config"
import type { collections as collectionDefinitions } from "../ardo.config"

declare module "virtual:ardo/collections" {
  interface CollectionRegistry extends CollectionData<typeof collectionDefinitions> {}
}
