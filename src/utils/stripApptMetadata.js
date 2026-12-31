/** Removes the hidden billing block that appointments keep inside "reason for visit" */
export const stripApptMetadata = (text) =>
  typeof text === 'string' ? text.replace(/<!--\s*APPT_METADATA:[\s\S]*?-->[ \t]*\n?/g, '').trim() : text;
