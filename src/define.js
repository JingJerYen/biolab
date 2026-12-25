// @ts-check
/**
 * Identity helper that gives experiment files full type-checking and editor completion.
 * @param {import('./types').Experiment} experiment
 * @returns {import('./types').Experiment}
 */
export function defineExperiment(experiment) {
  return experiment;
}

export { C, indicatorColor } from './engine/chem.js';
export { tr } from './lang.js';
