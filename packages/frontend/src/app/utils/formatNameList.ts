export const formatNameList = (names: string[], locale: string) =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format(names);
