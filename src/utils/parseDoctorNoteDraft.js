/** Parses a DOCTOR_NOTE AI response. Throws instead of returning an empty or partial note. */
export const parseDoctorNoteDraft = (res) => {
  const match = String(res?.draftText || '').match(/\{[\s\S]*\}/);
  if (match) {
    try {
      return JSON.parse(match[0]);
    } catch (e) {
      // handled below
    }
  }
  throw new Error('AI did not return a usable note. Nothing was saved.');
};
