import { ResolvingError } from '../errors';
import { mergeAllOf } from '../mergers/mergeAllOf';
import type { SchemaFragment } from '../types';
import type { WalkingOptions } from '../walker/types';

describe('mergeAllOf', () => {
  // Regression: mutually recursive allOf (A -> B -> A) caused _mergeAllOf to
  // call itself with the same resolved fragment before seen-cache was populated,
  // producing a RangeError (call stack overflow) in the caller.
  it('throws ResolvingError (not a stack overflow) for mutually recursive allOf schemas', () => {
    const schemaA: SchemaFragment = { allOf: [{ $ref: '#/B' }] };
    const schemaB: SchemaFragment = { allOf: [{ $ref: '#/A' }] };
    const refs: Record<string, SchemaFragment> = { '#/A': schemaA, '#/B': schemaB };

    const walkingOptions: WalkingOptions = {
      mergeAllOf: true,
      resolveRef: (_path, $ref) => refs[$ref] ?? {},
      maxRefDepth: null,
    };

    expect(() => mergeAllOf({ allOf: [{ $ref: '#/A' }] }, [], walkingOptions, new WeakMap())).toThrow(ResolvingError);
  });
});
