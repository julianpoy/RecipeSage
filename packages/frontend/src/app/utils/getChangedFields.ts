export const getChangedFields = <T extends object>(
  original: T,
  current: T,
): Partial<T> => {
  const changedFields: Partial<T> = { ...current };
  for (const key in changedFields) {
    if (JSON.stringify(current[key]) === JSON.stringify(original[key])) {
      delete changedFields[key];
    }
  }
  return changedFields;
};
