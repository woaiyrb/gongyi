(() => {
  'use strict';
  const object = value => value && typeof value === 'object' && !Array.isArray(value);
  const text = (value, max = 1600) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
  const strings = (value, min = 1, max = 16) => Array.isArray(value) && value.length >= min && value.length <= max && value.every(item => text(item));
  const shotIds = ['setting', 'activity', 'detail', 'voice', 'need', 'close'];
  function validPlan(plan, activityId, requireMaterials = false) {
    if (!object(plan) || !text(plan.title, 160) || !text(plan.summary, 2000) || !text(plan.followup, 2000)) return false;
    // Older saved drafts may not contain materials; a supplied list must be valid.
    if ((requireMaterials || plan.materials !== undefined) && !strings(plan.materials, requireMaterials ? 3 : 1, 12)) return false;
    const activity = plan.activity;
    if (!object(activity) || !text(activity.id, 80) || (activityId && activity.id !== activityId)) return false;
    if (!['title', 'reason', 'prompt', 'fallback', 'duration'].every(key => text(activity[key]))) return false;
    if (!strings(activity.steps, 3, 12) || !strings(activity.questions, 2, 8)) return false;
    if (!Array.isArray(plan.shots) || plan.shots.length !== shotIds.length) return false;
    if (!plan.shots.every((shot, index) => object(shot) && shot.id === shotIds[index] && ['title', 'framing', 'action', 'prompt', 'duration', 'source'].every(key => text(shot[key], key === 'action' ? 4000 : 1600)) && (shot.quality === undefined || text(shot.quality)))) return false;
    return ['preflight', 'gaps', 'qualityChecks', 'handoff'].every(key => strings(plan[key], 1, 20));
  }
  const schema = { validPlan, shotIds };
  if (typeof module !== 'undefined' && module.exports) module.exports = schema;
  else globalThis.ShootingPlanSchema = schema;
})();
