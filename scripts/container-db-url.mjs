/**
 * Resolve the URL used only inside the Compose app container. Keeping this
 * separate from the host's localhost URL prevents a restart from silently
 * pointing the app at its own loopback interface.
 */
export function containerDatabaseUrl(env) {
  if (env.DATABASE_URL_DOCKER) return env.DATABASE_URL_DOCKER;
  const username = env.POSTGRES_USER;
  const password = env.POSTGRES_PASSWORD;
  const database = env.POSTGRES_DB;
  if (!username || !password || !database) {
    throw new Error("POSTGRES_USER, POSTGRES_PASSWORD, and POSTGRES_DB are required for the app container.");
  }
  const url = new URL(`postgres://db:5432/${database}`);
  url.username = username;
  url.password = password;
  return url.toString();
}
