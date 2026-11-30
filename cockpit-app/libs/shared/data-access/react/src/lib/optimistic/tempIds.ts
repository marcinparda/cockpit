/**
 * Temporary client ids for optimistic creates, and the map to the id the API
 * generated. Can go once the API accepts client-generated ids (see ADR 0006).
 */

/** Thrown for a mutation whose parent create failed; it is dropped silently. */
export class ParentCreateFailedError extends Error {
  constructor(tempId: string) {
    super(`Parent create for ${tempId} failed`);
    this.name = 'ParentCreateFailedError';
  }
}

const tempIds = new Set<string>();
const realIds = new Map<string, string>();
const failedIds = new Set<string>();

/** A UUID, so it passes the same schemas as a server id. */
export function createTempId(): string {
  const id = crypto.randomUUID();
  tempIds.add(id);
  return id;
}

export function isTempId(id: string): boolean {
  return tempIds.has(id) && !realIds.has(id);
}

export function settleTempId(tempId: string, realId: string): void {
  realIds.set(tempId, realId);
}

export function failTempId(tempId: string): void {
  failedIds.add(tempId);
}

/**
 * The id to send to the API. Call it inside a mutation function, which runs
 * after its parent create because both share a scope: a temp id resolves to
 * the real one, a failed parent cancels the mutation.
 */
export function resolveId(id: string): string {
  if (!tempIds.has(id)) return id;
  const realId = realIds.get(id);
  if (realId !== undefined) return realId;
  if (failedIds.has(id)) throw new ParentCreateFailedError(id);
  throw new Error(
    `Temporary id ${id} has no server id yet: give the mutation the parent's scope`,
  );
}

/** The scope to queue under: a settled temp id maps to its real id's queue. */
export function scopeIdOf(id: string): string {
  return realIds.get(id) ?? id;
}
