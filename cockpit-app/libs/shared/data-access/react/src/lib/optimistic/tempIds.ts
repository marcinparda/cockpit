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
/** Real id -> the temp id it replaced, so both name one queue. */
const tempIdsByRealId = new Map<string, string>();
const failedIds = new Set<string>();

/** A UUID, so it passes the same schemas as a server id. */
export function createTempId(): string {
  const id = crypto.randomUUID();
  tempIds.add(id);
  return id;
}

/** Records the server id of a succeeded create: `resolveId` returns it from now on. */
export function settleTempId(tempId: string, realId: string): void {
  realIds.set(tempId, realId);
  tempIdsByRealId.set(realId, tempId);
}

/** Records a failed create: `resolveId` then cancels its queued children. */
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

/**
 * The queue an id belongs to. After a create succeeds the cache still holds
 * the temp id until its refetch, so taps arrive under either id: both map to
 * the temp id's queue and stay in call order.
 */
export function scopeIdOf(id: string): string {
  return tempIdsByRealId.get(id) ?? id;
}
