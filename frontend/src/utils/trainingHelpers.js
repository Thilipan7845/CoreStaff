/**
 * Safely extract and validate an array field from an API response payload.
 * Never silently converts malformed responses into valid empty arrays without flagging `isMalformed`.
 */
export function extractArrayField(data, fieldName) {
  if (data === undefined || data === null) {
    return { items: [], isMalformed: false };
  }
  if (typeof data !== 'object') {
    return { items: [], isMalformed: true };
  }
  const value = fieldName ? data[fieldName] : data;
  if (!Array.isArray(value)) {
    return { items: [], isMalformed: true };
  }
  return { items: value, isMalformed: false };
}
