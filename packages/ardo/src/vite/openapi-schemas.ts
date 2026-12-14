import type { Reference, RefResolver } from "./openapi-refs"

type Schema = {
  allOf?: SchemaValue[]
  description?: string
  format?: string
  items?: SchemaValue
  nullable?: boolean
  properties?: Record<string, SchemaValue>
  required?: string[]
  type?: string | string[]
}

type SchemaValue = boolean | Reference | Schema

export type OpenApiContent = Record<string, { schema?: SchemaValue } | undefined>

type ContentSchema = {
  type?: string
  properties: Array<{ name: string; type: string; required: boolean; description?: string }>
}

export function readContentSchema(
  value: SchemaValue | undefined,
  resolver: RefResolver,
  where: string
): ContentSchema {
  const resolved = resolveSchema(value, resolver, where)
  const object = typeof resolved === "object" ? resolved : undefined
  const items = resolveSchema(object?.items, resolver, `${where} items`)
  const fields = collectFields(items ?? object, resolver, where)
  const inferredObject = fields.properties.size > 0 ? "object" : undefined
  const type = schemaType(resolved) ?? inferredObject
  const itemType = schemaType(items) ?? inferredObject
  return {
    type: type === "array" && itemType != null ? `array of ${itemType}` : type,
    properties: [...fields.properties].flatMap(([name, field]) => {
      const property = resolveSchema(field, resolver, `${where} property ${JSON.stringify(name)}`)
      return property == null
        ? []
        : [
            {
              name,
              type: schemaType(property) ?? "unknown",
              required: fields.required.has(name),
              description: typeof property === "object" ? property.description : undefined,
            },
          ]
    }),
  }
}

function resolveSchema(value: SchemaValue | undefined, resolver: RefResolver, where: string) {
  if (typeof value === "boolean") return value
  if (value != null && typeof value === "object" && !Array.isArray(value))
    return resolver.resolve<Schema>(value, where)
}

function schemaType(value: Schema | boolean | undefined): string | undefined {
  if (typeof value === "boolean") return value ? "any" : "never"
  if (value == null) return
  const type = Array.isArray(value.type)
    ? value.type.join(" | ")
    : (value.type ??
      (value.properties != null ? "object" : value.items != null ? "array" : undefined))
  if (type == null) return value.format
  const detail = value.format == null ? type : `${type} (${value.format})`
  return value.nullable === true ? `${detail} | null` : detail
}

function collectFields(root: SchemaValue | undefined, resolver: RefResolver, where: string) {
  const properties = new Map<string, SchemaValue>()
  const required = new Set<string>()
  const seen = new Set<SchemaValue>()
  function visit(value: SchemaValue | undefined, location: string) {
    if (typeof value !== "object" || value == null || seen.has(value)) return
    seen.add(value)
    const schema = resolveSchema(value, resolver, location)
    if (typeof schema !== "object") return
    for (const [index, member] of (schema.allOf ?? []).entries())
      visit(member, `${location} allOf[${index}]`)
    for (const [name, property] of Object.entries(schema.properties ?? {}))
      properties.set(name, property)
    for (const name of schema.required ?? []) required.add(name)
  }
  visit(root, where)
  return { properties, required }
}
