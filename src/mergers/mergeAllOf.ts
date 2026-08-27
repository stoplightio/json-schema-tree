import { pathToPointer } from '@stoplight/json';

import { ResolvingError } from '../errors';
import type { SchemaFragment } from '../types';
import type { WalkerRefResolver, WalkingOptions } from '../walker/types';

const resolveAllOf = require('@stoplight/json-schema-merge-allof');

function _mergeAllOf(
  fragment: SchemaFragment,
  path: string[],
  resolveRef: WalkerRefResolver | null,
  seen: WeakMap<SchemaFragment, SchemaFragment>,
  resolvedInPriorIterations: Set<string> | null,
): SchemaFragment {
  const cached = seen.get(fragment);
  if (cached !== void 0) {
    return cached;
  }

  // Track $refs resolved in THIS iteration so we can add them to
  // resolvedInPriorIterations after the call completes.
  const refsThisIteration = resolvedInPriorIterations !== null ? new Set<string>() : null;

  const merged = resolveAllOf(fragment, {
    deep: false,
    resolvers: resolveAllOf.stoplightResolvers,
    ...(resolveRef !== null
      ? {
          $refResolver($ref: unknown) {
            if (typeof $ref !== 'string') {
              return {};
            }

            if (pathToPointer(path).startsWith($ref)) {
              throw new ResolvingError('Circular reference detected');
            }

            // A $ref seen in a prior do-while iteration means the chain is
            // circular (e.g. A→B→A). Throw instead of looping forever.
            if (resolvedInPriorIterations?.has($ref) === true) {
              throw new ResolvingError('Circular reference detected');
            }

            refsThisIteration?.add($ref);
            return resolveRef(null, $ref);
          },
        }
      : null),
  });

  // Promote this iteration's refs so the next iteration can detect cycles.
  if (resolvedInPriorIterations !== null && refsThisIteration !== null) {
    for (const ref of refsThisIteration) {
      resolvedInPriorIterations.add(ref);
    }
  }

  seen.set(fragment, merged);
  return merged;
}

export function mergeAllOf(
  fragment: SchemaFragment,
  path: string[],
  walkingOptions: WalkingOptions,
  seen: WeakMap<SchemaFragment, SchemaFragment>,
) {
  // One set shared across all do-while iterations; grows monotonically so any
  // $ref seen in iteration N will be detected as circular in iteration N+1.
  const resolvedInPriorIterations = walkingOptions.resolveRef !== null ? new Set<string>() : null;

  let merged = fragment;
  do {
    merged = _mergeAllOf(merged, path, walkingOptions.resolveRef, seen, resolvedInPriorIterations);
  } while ('allOf' in merged);

  return merged;
}
