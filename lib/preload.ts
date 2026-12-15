/**
 * Data a page already loaded for a widget in a merged call (e.g. GET /v1/me/home on the dashboard).
 * ready=false: wait for it instead of fetching. value=null: the part is missing, the widget loads it
 * itself. A widget given no preload (on other pages) loads its own data as before.
 */
export type Preload<T> = { ready: boolean; value: T | null };
