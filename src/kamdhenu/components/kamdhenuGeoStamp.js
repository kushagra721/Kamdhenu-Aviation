import { currentPosition } from '../../utils/geolocation.js';
import { stampPhoto } from '../../utils/stampPhoto.js';
import { kamdhenuApi } from '../../api/client.js';

/**
 * Burn the place, coordinates and moment into a photo before it is uploaded —
 * the GPS-camera stamp attendance already produces, now shared with job work's
 * before pictures and Mark As Done's after pictures.
 *
 * WHY THE SAME STAMP ON JOB WORK PHOTOS. A unit's before/after pair is the
 * evidence that the work happened, and it is looked at long after the day it
 * was taken — by a supervisor, a client, an auditor. A photograph that carries
 * its own where-and-when travels; a row in a table beside it does not survive
 * being forwarded, printed or exported.
 *
 * ⚠️ THE ADDRESS COMES FROM THE SERVER'S GEOCODER, NOT A SECOND ONE HERE.
 * `/attendance/geocode` is the same endpoint (and the same cache) the punch
 * uses, so the line printed across the picture is the string the system would
 * store for that point. A photo whose stamp disagreed with the record would be
 * worse than one with no stamp at all.
 *
 * ⚠️ EVERY STEP IS BEST EFFORT, AND THAT IS THE WHOLE CONTRACT. A denied
 * permission, a desktop with no GPS, a geocoder timeout, a canvas failure —
 * each degrades to less stamp, never to a lost photo. `stampPhoto` itself
 * returns the ORIGINAL file on any error. A stamp improves the evidence; it is
 * never a precondition for it, and a worker on a site with no signal must still
 * be able to log the work.
 *
 * Returns `{ file, lat, lng, address }` — the caller uploads `file` and can
 * show the rest. `file` is always usable: the stamped frame if it worked, the
 * original if it did not.
 */
export const geoStampPhoto = async (file) => {
  if (!file) return { file, lat: null, lng: null, address: null };

  let position = null;
  try {
    position = await currentPosition();
  } catch {
    // Denied, unavailable, or timed out. The photo is still worth having.
  }

  let address = null;
  if (position) {
    try {
      const geo = await kamdhenuApi.attendance.geocode({ lat: position.lat, lng: position.lng });
      address = geo?.address || null;
    } catch {
      // Keep the coordinates; only the readable line is lost.
    }
  }

  const stamped = await stampPhoto(file, {
    lat: position?.lat,
    lng: position?.lng,
    address,
    at: new Date(),
  });

  return { file: stamped || file, lat: position?.lat ?? null, lng: position?.lng ?? null, address };
};
