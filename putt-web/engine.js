// The two vision engines Live mode can use. Both have the same functions, so they can be compared.
import { fitBall, background, exposure, ballThere, findPutter, turn } from './detect.js';
import { learnBall, step } from './track.js';
import { learnFace } from './facetrack.js';

export const current = { name: 'Current', fitBall, background, exposure, ballThere, findPutter, turn, learnBall, learnFace, step };

let loading;
/** OpenCV is 11 MB, so it is only fetched when first chosen. */
export function loadOpenCv() {
  return loading ??= Promise.all([import('./vendor/opencv.js'), import('./cvengine.js')]).then(async ([lib, engine]) => {
    const cv = await lib.default();
    delete cv.then;                     // the module is "thenable"; leaving that in would hang any await on it
    return engine.openCvEngine(cv);
  }).catch(e => { loading = null; throw e; });
}
