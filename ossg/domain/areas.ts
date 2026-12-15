export const AREA_LEVELS = ["STATE", "LGA", "LCDA", "WARD"] as const;
export type AreaLevel = (typeof AREA_LEVELS)[number];

export type AreaRow = {
  id: string;
  level: AreaLevel;
  name: string;
  parentId: string | null;
  stateId: string;
  abbreviation: string | null;
};

/** "Ikeja › Ojodu › Ward 1": the names below the state, or the state's own name. */
export function areaPath(area: AreaRow, byId: Map<string, AreaRow>): string {
  const names: string[] = [];
  for (
    let node: AreaRow | undefined = area;
    node && node.level !== "STATE";
    node = node.parentId ? byId.get(node.parentId) : undefined
  ) {
    names.unshift(node.name);
  }
  return names.join(" › ") || area.name;
}

export type BoundaryRow = {
  statename: string | null;
  lganame: string | null;
  lcdaname: string | null;
  wardname: string | null;
};

export type NewArea = {
  level: AreaLevel;
  name: string;
  key: string;
  parentKey: string | null;
};

const clean = (value: string | null) => (value ?? "").trim();

/** The tree the boundary rows describe: state, LGA, LCDA (only where named), ward. */
export function areasFromRows(rows: BoundaryRow[]): NewArea[] {
  const found = new Map<string, NewArea>();
  const add = (level: AreaLevel, name: string, parentKey: string | null) => {
    const segment = `${level}:${name.toLowerCase()}`;
    const key = parentKey ? `${parentKey}|${segment}` : segment;
    if (!found.has(key)) found.set(key, { level, name, key, parentKey });
    return key;
  };

  for (const row of rows) {
    const state = clean(row.statename);
    const lga = clean(row.lganame);
    if (!state || !lga) continue;
    const lgaKey = add("LGA", lga, add("STATE", state, null));
    const lcda = clean(row.lcdaname);
    const parent = lcda ? add("LCDA", lcda, lgaKey) : lgaKey;
    const ward = clean(row.wardname);
    if (ward) add("WARD", ward, parent);
  }
  return [...found.values()];
}
