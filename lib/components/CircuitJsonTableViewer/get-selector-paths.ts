export interface SelectorPathElement {
  type: string
  name?: string
  primary_id: string
  other_ids: { [key: string]: string }
}

/**
 * Adds a `selector_path` to every named element. Parent lookups go through a
 * `type -> primary_id` index so each element is found once instead of scanning
 * the full element list for every name.
 */
export const addSelectorPaths = <T extends SelectorPathElement>(
  elements: T[],
): (T & { selector_path: string })[] => {
  const elementsByType = new Map<string, Map<string, T>>()
  for (const element of elements) {
    let elementsById = elementsByType.get(element.type)
    if (!elementsById) {
      elementsById = new Map()
      elementsByType.set(element.type, elementsById)
    }
    // Match Array.find semantics: keep the first element for duplicate ids.
    if (!elementsById.has(element.primary_id)) {
      elementsById.set(element.primary_id, element)
    }
  }

  const getSelectorPath = (element: SelectorPathElement): string => {
    const parentKey = Object.keys(element.other_ids).find((key) =>
      key.startsWith("source_"),
    )
    if (!parentKey) return `.${element.name}`
    const parentType = parentKey.slice(0, -3) // trim "_id"
    const parent = elementsByType
      .get(parentType)
      ?.get(element.other_ids[parentKey])

    if (!parent) return `??? > .${element.name}`

    if (!("name" in parent)) return `#${parent.primary_id} > .${element.name}`

    return `${getSelectorPath(parent)} > .${element.name}`
  }

  return elements.map((element) => ({
    ...element,
    selector_path: "name" in element ? getSelectorPath(element) : "",
  }))
}
