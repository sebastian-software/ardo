import { MagicString } from "magic-string"
import { parseSync, Visitor, type ESTree, type Plugin } from "vite"

export function imageTransformPlugin(): Plugin {
  return {
    name: "ardo:image-imports",
    enforce: "pre",
    transform(code, id) {
      if (!/\.[jt]sx$/u.test(id) || id.includes("/node_modules/") || !code.includes("ArdoImage"))
        return
      return transformImageImports(code, id)
    },
  }
}

/** Keep URL imports usable outside ArdoImage, even in the same component. */
export function transformImageImports(code: string, id: string) {
  const { program, errors } = parseSync(id, code)
  if (errors.length) return
  const { components, images } = imageImports(program)
  if (!components.size || !images.size) return

  return rewriteSources(code, { components, images }, collectElements(program))
}

function rewriteSources(
  code: string,
  { components, images }: ReturnType<typeof imageImports>,
  { elements, shadowed }: ReturnType<typeof collectElements>
) {
  const result = new MagicString(code)
  const prepared = new Map<string, string>()
  for (const element of elements) {
    if (
      element.name.type !== "JSXIdentifier" ||
      !components.has(element.name.name) ||
      shadowed(element.name.name, element.start)
    )
      continue
    const match = directSource(element)
    if (!match || shadowed(match.ref.name, match.ref.start)) continue
    const source = images.get(match.ref.name)
    if (!source) continue
    const local = preparedImport(source, prepared, result)
    result.update(match.src.name.start, match.src.name.end, "image")
    result.update(match.ref.start, match.ref.end, local)
  }
  if (!prepared.size) return
  return { code: result.toString(), map: result.generateMap({ hires: true }) }
}

function imageImports(program: ESTree.Program) {
  const components = new Set<string>()
  const images = new Map<string, string>()
  for (const statement of program.body) {
    if (statement.type !== "ImportDeclaration" || statement.importKind === "type") continue
    const source = statement.source.value
    for (const specifier of statement.specifiers) {
      if (
        (source === "ardo" || source === "ardo/ui") &&
        specifier.type === "ImportSpecifier" &&
        specifier.importKind !== "type" &&
        specifier.imported.type === "Identifier" &&
        specifier.imported.name === "ArdoImage"
      )
        components.add(specifier.local.name)
      if (
        specifier.type === "ImportDefaultSpecifier" &&
        /^[^?#]+\.(?:avif|gif|jpe?g|png|svg|webp)$/iu.test(source)
      )
        images.set(specifier.local.name, source)
    }
  }
  return { components, images }
}

function directSource({ attributes }: ESTree.JSXOpeningElement) {
  if (attributes.some((a) => a.type === "JSXAttribute" && a.name.name === "image")) return
  // A later spread can replace src at runtime.
  const src = [...attributes]
    .reverse()
    .find((a) => a.type === "JSXSpreadAttribute" || a.name.name === "src")
  if (src?.type !== "JSXAttribute" || src.value?.type !== "JSXExpressionContainer") return
  const ref = src.value.expression
  if (ref.type === "Identifier") return { src, ref }
}

function preparedImport(source: string, prepared: Map<string, string>, result: MagicString) {
  let local = prepared.get(source)
  if (!local) {
    local = `__ardoImage${prepared.size}`
    while (result.original.includes(local)) local += "_"
    prepared.set(source, local)
    result.append(`\nimport ${local} from ${JSON.stringify(`${source}?ardo-image`)};\n`)
  }
  return local
}

// Record declarations before resolving JSX references, including references above a declaration.
function collectElements(program: ESTree.Program) {
  const elements: ESTree.JSXOpeningElement[] = []
  const scopes: ESTree.Node[] = []
  const bindings = new Map<string, ESTree.Span[]>()
  function bind(pattern: ESTree.ParamPattern, scope: ESTree.Span | undefined = scopes.at(-1)) {
    if (!scope) return
    switch (pattern.type) {
      case "Identifier": {
        const ranges = bindings.get(pattern.name) ?? []
        ranges.push(scope)
        bindings.set(pattern.name, ranges)
        break
      }
      case "ObjectPattern":
        for (const property of pattern.properties)
          bind(property.type === "Property" ? property.value : property.argument, scope)
        break
      case "ArrayPattern":
        for (const item of pattern.elements) if (item) bind(item, scope)
        break
      case "AssignmentPattern":
        bind(pattern.left, scope)
        break
      case "RestElement":
        bind(pattern.argument, scope)
        break
      case "TSParameterProperty":
        bind(pattern.parameter, scope)
        break
    }
  }
  function enter(node: ESTree.Node) {
    scopes.push(node)
  }
  function leave() {
    scopes.pop()
  }
  function enterFunction(node: ESTree.Function | ESTree.ArrowFunctionExpression) {
    if (node.type !== "ArrowFunctionExpression" && node.id)
      bind(node.id, node.type === "FunctionExpression" ? node : scopes.at(-1))
    enter(node)
    for (const param of node.params) bind(param)
  }
  new Visitor({
    JSXOpeningElement(node) {
      elements.push(node)
    },
    ArrowFunctionExpression: enterFunction,
    "ArrowFunctionExpression:exit": leave,
    FunctionDeclaration: enterFunction,
    "FunctionDeclaration:exit": leave,
    FunctionExpression: enterFunction,
    "FunctionExpression:exit": leave,
    ForStatement: enter,
    "ForStatement:exit": leave,
    ForInStatement: enter,
    "ForInStatement:exit": leave,
    ForOfStatement: enter,
    "ForOfStatement:exit": leave,
    SwitchStatement: enter,
    "SwitchStatement:exit": leave,
    BlockStatement: enter,
    "BlockStatement:exit": leave,
    CatchClause(node) {
      if (node.param) bind(node.param, node)
    },
    VariableDeclaration(node) {
      const scope =
        node.kind === "var"
          ? [...scopes].reverse().find((parent) => isFunctionScope(parent))
          : scopes.at(-1)
      if (scope) for (const decl of node.declarations) bind(decl.id, scope)
    },
    ClassExpression(node) {
      if (node.id) bind(node.id, node)
    },
    ClassDeclaration(node) {
      if (node.id) bind(node.id)
    },
  }).visit(program)
  return {
    elements,
    shadowed: (name: string, pos: number) =>
      bindings.get(name)?.some((scope) => scope.start <= pos && pos < scope.end),
  }
}

function isFunctionScope(node: ESTree.Node) {
  return (
    node.type === "FunctionDeclaration" ||
    node.type === "FunctionExpression" ||
    node.type === "ArrowFunctionExpression"
  )
}
