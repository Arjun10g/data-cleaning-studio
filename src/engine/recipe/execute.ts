import type { ColumnSchema, DatasetId } from '../types';
import { compileStep, type CompileCtx, type CompiledStep } from './compile';
import { quoteIdent } from './sqlUtils';
import { stepTargetId, type Recipe, type RecipeStep } from './types';

/**
 * Pipeline compilation result for a specific target dataset:
 * a sequence of named views, each produced by a compiled step, culminating
 * in `finalView`. Caller (engine worker) executes `CREATE OR REPLACE VIEW`s.
 */
export interface CompiledPipeline {
  target: DatasetId;
  views: { name: string; sql: string; outSchema: ColumnSchema[] }[];
  finalView: string;
  finalSchema: ColumnSchema[];
}

function viewNameFor(datasetId: DatasetId, stepIndex: number): string {
  return `v_${datasetId}_${stepIndex}`;
}

export function baseViewName(datasetId: DatasetId): string {
  return `raw_${datasetId}`;
}

export function currentViewName(datasetId: DatasetId): string {
  return `current_${datasetId}`;
}

/**
 * Compile the full recipe into per-target view pipelines.
 * Returns pipelines in dependency order; a join/union output is defined
 * after both its inputs have their `current_<id>` view up to date.
 */
export function compileRecipe(
  recipe: Recipe,
  rawSchemas: Map<DatasetId, ColumnSchema[]>,
): CompiledPipeline[] {
  // Track current state per dataset id.
  const currentSchemas = new Map<DatasetId, ColumnSchema[]>();
  const currentRef = new Map<DatasetId, string>();
  for (const [id, schema] of rawSchemas) {
    currentSchemas.set(id, schema);
    currentRef.set(id, baseViewName(id));
  }

  const pipelines = new Map<DatasetId, CompiledPipeline>();

  recipe.steps.forEach((step, i) => {
    if (!recipe.enabled[i]) return;
    const targetId = stepTargetId(step);
    const ctx: CompileCtx = {
      schemas: new Map(currentSchemas),
      // inputRef must return a *quoted* SQL identifier so that dataset IDs
      // containing non-alphanumeric characters (e.g. '-' from nanoid) don't
      // confuse the SQL parser.
      inputRef: (id) => quoteIdent(currentRef.get(id) ?? baseViewName(id)),
    };
    const compiled: CompiledStep = compileStep(step, ctx);
    const viewName = viewNameFor(targetId, i);

    let pipeline = pipelines.get(targetId);
    if (!pipeline) {
      pipeline = { target: targetId, views: [], finalView: viewName, finalSchema: compiled.outSchema };
      pipelines.set(targetId, pipeline);
    }
    pipeline.views.push({ name: viewName, sql: compiled.sql, outSchema: compiled.outSchema });
    pipeline.finalView = viewName;
    pipeline.finalSchema = compiled.outSchema;

    // Update tracking maps: subsequent steps see the new view + schema.
    currentSchemas.set(targetId, compiled.outSchema);
    currentRef.set(targetId, viewName);
  });

  // Final `current_<id>` aliases for every dataset that saw any step.
  const result: CompiledPipeline[] = [];
  for (const p of pipelines.values()) {
    p.views.push({
      name: currentViewName(p.target),
      sql: `SELECT * FROM ${quoteIdent(p.finalView)}`,
      outSchema: p.finalSchema,
    });
    result.push(p);
  }
  return result;
}

/**
 * Find the earliest enabled step index whose compiled SQL depends on a given step.
 * Useful for cache invalidation after recipe edits.
 */
export function firstDownstreamIndex(recipe: Recipe, editedIndex: number): number {
  const targets = new Set<DatasetId>();
  const step = recipe.steps[editedIndex];
  if (!step) return recipe.steps.length;
  targets.add(stepTargetId(step));
  for (let i = editedIndex + 1; i < recipe.steps.length; i++) {
    const s = recipe.steps[i]!;
    if (s.kind === 'join') {
      if (targets.has(s.left) || targets.has(s.right)) targets.add(s.outputId);
    } else if (s.kind === 'union') {
      if (s.inputs.some((id) => targets.has(id))) targets.add(s.outputId);
    }
  }
  return editedIndex + 1;
}

export type { RecipeStep };
