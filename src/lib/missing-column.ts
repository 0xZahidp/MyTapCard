/** True when the database doesn't have a column yet because its SQL hasn't been run. */
export function isMissingColumn(error: { code?: string } | null): boolean {
  // PGRST204: the API doesn't know the column. 42703: Postgres itself doesn't.
  return error?.code === "PGRST204" || error?.code === "42703";
}
