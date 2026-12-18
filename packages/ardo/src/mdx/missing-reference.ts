import { suggestOptionName } from "../config/option-keys"
import { builtInMdxNames } from "./built-in-names"
import type { ArdoMDXComponents } from "./components-context"

/** Ferromark calls this during render when neither its authored bindings nor the provider resolve a tag. */
export function missingMdxReference(
  id: string,
  component: boolean,
  components: ArdoMDXComponents
): Error {
  // A generated route provides only the built-ins its page uses, so suggest the others too.
  const suggestion = suggestOptionName(id, [
    ...new Set([...Object.keys(components), ...builtInMdxNames]),
  ])
  const hint = suggestion == null ? "" : ` Did you mean ${JSON.stringify(suggestion)}?`
  return new Error(
    `Expected ${component ? "component" : "object"} \`${id}\` to be defined: import it or add it to the components map in app/root.tsx.${hint}`
  )
}
