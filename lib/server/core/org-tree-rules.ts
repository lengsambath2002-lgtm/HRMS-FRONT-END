/**
 * Port of org/service/OrgTreeRules + org/model/OrgUnitType: rules of a company's unit tree, free of
 * the database. The tree is given as maps: unit id -> parent id (null for a top unit), unit id -> type,
 * unit id -> head user id.
 */
export type OrgUnitType =
  | 'GROUP'
  | 'COMPANY'
  | 'SUBSIDIARY'
  | 'BRANCH'
  | 'BUSINESS_UNIT'
  | 'DIVISION'
  | 'DEPARTMENT'
  | 'SECTION'
  | 'TEAM';

export const ORG_UNIT_TYPES: Record<
  OrgUnitType,
  { rank: number; label: string }
> = {
  GROUP: { rank: 0, label: 'Organization Group' },
  COMPANY: { rank: 1, label: 'Company' },
  SUBSIDIARY: { rank: 2, label: 'Subsidiary' },
  BRANCH: { rank: 3, label: 'Branch' },
  BUSINESS_UNIT: { rank: 4, label: 'Business Unit' },
  DIVISION: { rank: 5, label: 'Division' },
  DEPARTMENT: { rank: 6, label: 'Department' },
  SECTION: { rank: 7, label: 'Section' },
  TEAM: { rank: 8, label: 'Team' }
};

export function isOrgUnitType(t: unknown): t is OrgUnitType {
  return (
    typeof t === 'string' &&
    Object.prototype.hasOwnProperty.call(ORG_UNIT_TYPES, t)
  );
}

/** True when a unit of kind `child` may sit directly under a unit of kind `parent`. */
export function mayBeUnder(
  child: OrgUnitType,
  parent: OrgUnitType | null | undefined
): boolean {
  return (
    parent == null || ORG_UNIT_TYPES[child].rank >= ORG_UNIT_TYPES[parent].rank
  );
}

export type ParentMap = Map<number, number | null>;

/** Null when `unitId` may be placed under `newParentId` (null = top level), otherwise the reason. */
export function whyNotMove(
  parentOf: ParentMap,
  typeOf: Map<number, OrgUnitType>,
  unitId: number,
  newParentId: number | null
): string | null {
  if (newParentId == null) return null;
  if (!typeOf.has(newParentId)) return 'The new parent unit does not exist.';
  if (newParentId === unitId) return 'A unit cannot be placed under itself.';
  if (ancestors(parentOf, newParentId).includes(unitId)) {
    return 'A unit cannot be placed under one of its own sub-units.';
  }
  const child = typeOf.get(unitId) ?? 'DEPARTMENT';
  const parent = typeOf.get(newParentId)!;
  if (!mayBeUnder(child, parent)) {
    return `A ${ORG_UNIT_TYPES[child].label} cannot be placed under a ${ORG_UNIT_TYPES[parent].label}.`;
  }
  return null;
}

/** Ids of the unit's ancestors, nearest first (stops safely on a broken cycle). */
export function ancestors(
  parentOf: ParentMap,
  unitId: number | null | undefined
): number[] {
  const out: number[] = [];
  const seen = new Set<number>();
  let p = unitId == null ? null : parentOf.get(unitId) ?? null;
  while (p != null && !seen.has(p)) {
    seen.add(p);
    out.push(p);
    p = parentOf.get(p) ?? null;
  }
  return out;
}

export function childrenOf(parentOf: ParentMap): Map<number, number[]> {
  const children = new Map<number, number[]>();
  parentOf.forEach((parent, id) => {
    if (parent != null) {
      if (!children.has(parent)) children.set(parent, []);
      children.get(parent)!.push(id);
    }
  });
  return children;
}

/** The unit and every unit below it (breadth first, the unit itself first). */
export function subtree(parentOf: ParentMap, unitId: number): Set<number> {
  const children = childrenOf(parentOf);
  const out = new Set<number>();
  const todo: number[] = [unitId];
  while (todo.length) {
    const u = todo.shift()!;
    if (!out.has(u)) {
      out.add(u);
      todo.push(...(children.get(u) ?? []));
    }
  }
  return out;
}

/**
 * The person an employee of `unitId` reports to: the unit's head, or when the unit has no head or the
 * employee is the head, the nearest head further up. Null when there is none.
 */
export function nearestHead(
  parentOf: ParentMap,
  headOf: Map<number, number>,
  unitId: number | null | undefined,
  employeeId: number | null | undefined
): number | null {
  if (unitId == null) return null;
  for (const u of [unitId, ...ancestors(parentOf, unitId)]) {
    const head = headOf.get(u);
    if (head != null && head !== employeeId) return head;
  }
  return null;
}

/** Head of the nearest unit of `type` at or above `unitId` (never the employee). */
export function nearestHeadOfType(
  parentOf: ParentMap,
  headOf: Map<number, number>,
  typeOf: Map<number, OrgUnitType>,
  unitId: number | null | undefined,
  type: OrgUnitType | null | undefined,
  employeeId: number | null | undefined
): number | null {
  if (unitId == null || type == null) return null;
  for (const u of [unitId, ...ancestors(parentOf, unitId)]) {
    if (typeOf.get(u) === type) {
      const head = headOf.get(u);
      if (head != null && head !== employeeId) return head;
    }
  }
  return null;
}

/** New sibling order after moving `unitId` to position `index` among `siblings`. */
export function reorder(
  siblings: number[],
  unitId: number,
  index: number
): number[] {
  const out = siblings.filter((s) => s !== unitId);
  const i = Math.max(0, Math.min(index, out.length));
  out.splice(i, 0, unitId);
  return out;
}
