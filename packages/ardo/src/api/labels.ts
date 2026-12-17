/** Generated API reference text. The source comments, examples, and names are copied as written. */
export type ApiLabels = {
  title: string
  otherExports: string
  class: string
  component: string
  enum: string
  function: string
  interface: string
  namespace: string
  type: string
  variable: string
  props: string
  propsType: (type: string) => string
  noProps: string
  incompleteProps: string
  values: string
  properties: string
  incompleteProperties: string
  overload: string
  callSignature: string
  indexSignatures: string
  parameters: string
  returns: string
  name: string
  memberType: string
  required: string
  description: string
  yes: string
  no: string
  deprecatedNote: string
  deprecated: (note: string) => string
  addedIn: (version: string) => string
  throws: string
  example: string
  propertyExample: (name: string) => string
  seeAlso: string
  see: (links: string) => string
  readonly: string
  static: string
  abstract: string
  defaultValue: (value: string) => string
  /** Meta description of a declaration page whose source comment has no summary. */
  pageDescription?: (name: string) => string
  /** Meta description of the API index page. */
  indexDescription?: string
}

export const englishApiLabels: ApiLabels = {
  title: "API Reference",
  otherExports: "Other exports",
  class: "Classes",
  component: "Components",
  enum: "Enums",
  function: "Functions",
  interface: "Interfaces",
  namespace: "Namespaces",
  type: "Types",
  variable: "Variables",
  props: "Props",
  propsType: (type) => `Props type: ${type}`,
  noProps: "This component takes no props.",
  incompleteProps:
    "Additional members may be defined by the props type above; this table shows the members that could be expanded.",
  values: "Values",
  properties: "Properties",
  incompleteProperties:
    "Additional members may be defined by the type expression above; this table shows the members that could be expanded.",
  overload: "Overload",
  callSignature: "Call signature",
  indexSignatures: "Index signatures",
  parameters: "Parameters",
  returns: "Returns",
  name: "Name",
  memberType: "Type",
  required: "Required",
  description: "Description",
  yes: "Yes",
  no: "No",
  deprecatedNote: "Deprecated.",
  deprecated: (note) => `Deprecated: ${note}.`,
  addedIn: (version) => `Added in ${version}.`,
  throws: "Throws",
  example: "Example",
  propertyExample: (name) => `${name} example`,
  seeAlso: "See also",
  see: (links) => `See ${links}.`,
  readonly: "Readonly.",
  static: "Static.",
  abstract: "Abstract.",
  defaultValue: (value) => `Default: ${value}.`,
  pageDescription: (name) => `API reference for ${name}.`,
  indexDescription: "Every public export, with its signature, parameters, and documentation.",
}

const localeLabels: Record<string, ApiLabels> = {
  de: {
    title: "API-Referenz",
    otherExports: "Weitere Exporte",
    class: "Klassen",
    component: "Komponenten",
    enum: "Aufzählungen",
    function: "Funktionen",
    interface: "Schnittstellen",
    namespace: "Namensräume",
    type: "Typen",
    variable: "Variablen",
    props: "Props",
    propsType: (type) => `Props-Typ: ${type}`,
    noProps: "Diese Komponente erwartet keine Props.",
    incompleteProps:
      "Der Props-Typ oben kann weitere Member definieren. Die Tabelle zeigt die Member, die Ardo auflösen konnte.",
    values: "Werte",
    properties: "Eigenschaften",
    incompleteProperties:
      "Der Typausdruck oben kann weitere Member definieren. Die Tabelle zeigt die Member, die Ardo auflösen konnte.",
    overload: "Überladung",
    callSignature: "Aufrufsignatur",
    indexSignatures: "Indexsignaturen",
    parameters: "Parameter",
    returns: "Rückgabewert",
    name: "Name",
    memberType: "Typ",
    required: "Erforderlich",
    description: "Beschreibung",
    yes: "Ja",
    no: "Nein",
    deprecatedNote: "Veraltet.",
    deprecated: (note) => `Veraltet: ${note}.`,
    addedIn: (version) => `Hinzugefügt in ${version}.`,
    throws: "Ausnahmen",
    example: "Beispiel",
    propertyExample: (name) => `Beispiel für ${name}`,
    seeAlso: "Siehe auch",
    see: (links) => `Siehe ${links}.`,
    readonly: "Schreibgeschützt.",
    static: "Statisch.",
    abstract: "Abstrakt.",
    defaultValue: (value) => `Standardwert: ${value}.`,
    pageDescription: (name) => `API-Referenz für ${name}.`,
    indexDescription: "Alle öffentlichen Exporte mit Signatur, Parametern und Dokumentation.",
  },
  es: {
    title: "Referencia de la API",
    otherExports: "Otras exportaciones",
    class: "Clases",
    component: "Componentes",
    enum: "Enumeraciones",
    function: "Funciones",
    interface: "Interfaces",
    namespace: "Espacios de nombres",
    type: "Tipos",
    variable: "Variables",
    props: "Props",
    propsType: (type) => `Tipo de las props: ${type}`,
    noProps: "Este componente no admite props.",
    incompleteProps:
      "El tipo de las props puede definir otros miembros. La tabla muestra los que Ardo pudo resolver.",
    values: "Valores",
    properties: "Propiedades",
    incompleteProperties:
      "La expresión de tipo puede definir otros miembros. La tabla muestra los que Ardo pudo resolver.",
    overload: "Sobrecarga",
    callSignature: "Firma de llamada",
    indexSignatures: "Firmas de índice",
    parameters: "Parámetros",
    returns: "Valor devuelto",
    name: "Nombre",
    memberType: "Tipo",
    required: "Obligatorio",
    description: "Descripción",
    yes: "Sí",
    no: "No",
    deprecatedNote: "Obsoleto.",
    deprecated: (note) => `Obsoleto: ${note}.`,
    addedIn: (version) => `Añadido en ${version}.`,
    throws: "Excepciones",
    example: "Ejemplo",
    propertyExample: (name) => `Ejemplo de ${name}`,
    seeAlso: "Véase también",
    see: (links) => `Véase ${links}.`,
    readonly: "Solo lectura.",
    static: "Estático.",
    abstract: "Abstracto.",
    defaultValue: (value) => `Valor predeterminado: ${value}.`,
    pageDescription: (name) => `Referencia de la API de ${name}.`,
    indexDescription:
      "Todas las exportaciones públicas, con su firma, sus parámetros y su documentación.",
  },
  fr: {
    title: "Référence de l’API",
    otherExports: "Autres exports",
    class: "Classes",
    component: "Composants",
    enum: "Énumérations",
    function: "Fonctions",
    interface: "Interfaces",
    namespace: "Espaces de noms",
    type: "Types",
    variable: "Variables",
    props: "Props",
    propsType: (type) => `Type des props : ${type}`,
    noProps: "Ce composant ne prend aucune prop.",
    incompleteProps:
      "Le type des props peut définir d’autres membres. Le tableau présente ceux qu’Ardo a pu résoudre.",
    values: "Valeurs",
    properties: "Propriétés",
    incompleteProperties:
      "L’expression de type peut définir d’autres membres. Le tableau présente ceux qu’Ardo a pu résoudre.",
    overload: "Surcharge",
    callSignature: "Signature d’appel",
    indexSignatures: "Signatures d’index",
    parameters: "Paramètres",
    returns: "Valeur de retour",
    name: "Nom",
    memberType: "Type",
    required: "Obligatoire",
    description: "Description",
    yes: "Oui",
    no: "Non",
    deprecatedNote: "Obsolète.",
    deprecated: (note) => `Obsolète : ${note}.`,
    addedIn: (version) => `Ajouté dans ${version}.`,
    throws: "Exceptions",
    example: "Exemple",
    propertyExample: (name) => `Exemple pour ${name}`,
    seeAlso: "Voir aussi",
    see: (links) => `Voir ${links}.`,
    readonly: "Lecture seule.",
    static: "Statique.",
    abstract: "Abstrait.",
    defaultValue: (value) => `Valeur par défaut : ${value}.`,
    pageDescription: (name) => `Référence de l’API de ${name}.`,
    indexDescription:
      "Toutes les exportations publiques, avec leur signature, leurs paramètres et leur documentation.",
  },
}

export function resolveApiLabels(locale?: string, labels?: Partial<ApiLabels>): ApiLabels {
  const language = locale?.toLowerCase().split(/[-_]/u)[0]
  const defaults =
    language != null && Object.hasOwn(localeLabels, language)
      ? localeLabels[language]
      : englishApiLabels
  return labels == null ? defaults : { ...defaults, ...labels }
}
