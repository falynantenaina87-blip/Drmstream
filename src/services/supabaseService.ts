import {
  ConnectionStatus,
  GroupedWork,
  RawFilmRow,
  RawLecteurRow,
  ServiceCheckResult
} from '../types';
import {
  groupSupabaseCatalog,
  mergeGroupedWorks,
  cleanTitleForSearch,
  buildTitleSearchCandidates,
  smartSearchWorks
} from '../utils/catalogLogic';
import { sortWorksAtoZ, stripVisualAssetsForHome } from '../utils/catalogCache';

const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p';

// Projection minimale (6 colonnes) pour l'import A-Z : réduit la bande passante ~50% par titre
const CATALOG_TITLE_FIELDS = 'id,media_type,titre,titre_serie,annee,tmdb_id';

const LIGHTWEIGHT_FILM_FIELDS =
  'id,media_type,titre,titre_serie,saison,episode,code_episode,annee,cle_tri,tmdb_id,slug';

const LIGHTWEIGHT_LECTEUR_FIELDS =
  'id,film_id,nom_serveur,fournisseur,url_iframe,langue,statut,qualite';

const DISCOVERY_CACHE_KEY = 'dramastream_discovery_cache_v2';
const DISCOVERY_TTL_MS = 6 * 60 * 60 * 1000;
const LECTEURS_MEM_CACHE = new Map<string, { fetchedAt: number; rows: RawLecteurRow[] }>();
const LECTEURS_TTL_MS = 30 * 60 * 1000;

export const SERVER_TMDB_PROXY_TOKEN = '__SERVER_PROXY__';

export interface RuntimeSupabaseConfig {
  supabaseUrl: string;
  supabaseAnonKey: string;
  tmdbApiKey: string;
}

export async function resolveRuntimeConfig(
  buildUrl: string,
  buildKey: string,
  buildTmdbKey: string
): Promise<RuntimeSupabaseConfig> {
  const cleanBuildUrl = buildUrl.trim();
  const cleanBuildKey = buildKey.trim();
  const cleanBuildTmdb = buildTmdbKey.trim();

  if (cleanBuildUrl && cleanBuildKey && cleanBuildTmdb) {
    return {
      supabaseUrl: cleanBuildUrl,
      supabaseAnonKey: cleanBuildKey,
      tmdbApiKey: cleanBuildTmdb
    };
  }

  try {
    const res = await fetch('/api/runtime-config', { cache: 'no-store' });
    if (res.ok) {
      const data = (await res.json()) as {
        supabaseUrl?: string;
        supabaseAnonKey?: string;
        tmdbEnabled?: boolean;
      };
      return {
        supabaseUrl: cleanBuildUrl || (data.supabaseUrl || '').trim(),
        supabaseAnonKey: cleanBuildKey || (data.supabaseAnonKey || '').trim(),
        tmdbApiKey: cleanBuildTmdb || (data.tmdbEnabled ? SERVER_TMDB_PROXY_TOKEN : '')
      };
    }
  } catch {
    // Hors serveur Node (ex: WebView Android autonome) : utiliser uniquement les variables Vite
  }

  return {
    supabaseUrl: cleanBuildUrl,
    supabaseAnonKey: cleanBuildKey,
    tmdbApiKey: cleanBuildTmdb
  };
}

function normalizeSupabaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, '');
}

function isValidHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function buildSupabaseHeaders(anonKey: string, extra?: Record<string, string>): HeadersInit {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    Accept: 'application/json',
    ...extra
  };
}

function parseContentRangeTotal(header: string | null): number | undefined {
  if (!header) return undefined;
  const slashIdx = header.indexOf('/');
  if (slashIdx < 0) return undefined;
  const rawTotal = header.slice(slashIdx + 1).trim();
  const parsed = Number(rawTotal);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function formatInFilterList(ids: string[]): string {
  return ids
    .map(id => id.trim())
    .filter(Boolean)
    .map(id => (/^\d+$/.test(id) ? id : `"${id.replace(/"/g, '')}"`))
    .join(',');
}

function quotePostgrestValue(raw: string): string {
  return `"${raw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

function normalizeMatchKey(raw: string): string {
  return cleanTitleForSearch(raw)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function readSupabaseErrorHint(res: Response): Promise<string> {
  try {
    const text = await res.text();
    if (!text) return '';
    const parsed = JSON.parse(text) as { message?: string; hint?: string; code?: string };
    return parsed.message || parsed.hint || parsed.code || '';
  } catch {
    return '';
  }
}

function formatSupabaseHttpError(status: number, detail?: string): string {
  if (status === 401 || status === 403) {
    return `Accès Supabase refusé (HTTP ${status}). Vérifiez votre clé anon et les politiques RLS.`;
  }
  if (status === 404) {
    return 'Table « films » introuvable dans Supabase. Exécutez supabase/schema.sql.';
  }
  if (status >= 500) {
    return `Le serveur Supabase est temporairement indisponible (HTTP ${status}).`;
  }
  return detail ? `Erreur Supabase (HTTP ${status}) : ${detail}` : `Erreur Supabase (HTTP ${status}).`;
}

async function tmdbFetchJson(
  pathWithParams: string,
  apiKey: string
): Promise<{ status: number; data: Record<string, unknown> | null }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return { status: 0, data: null };

  if (cleanKey === SERVER_TMDB_PROXY_TOKEN) {
    try {
      const res = await fetch(`/api/tmdb-proxy?path=${encodeURIComponent(pathWithParams)}`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return { status: res.status, data: null };
      return { status: res.status, data: (await res.json()) as Record<string, unknown> };
    } catch {
      return { status: 0, data: null };
    }
  }

  const isBearer = cleanKey.length > 40 || cleanKey.startsWith('eyJ');
  const url = isBearer
    ? `https://api.themoviedb.org/3${pathWithParams}`
    : `https://api.themoviedb.org/3${pathWithParams}${
        pathWithParams.includes('?') ? '&' : '?'
      }api_key=${encodeURIComponent(cleanKey)}`;

  try {
    const res = await fetch(url, {
      headers: isBearer
        ? { Authorization: `Bearer ${cleanKey}`, Accept: 'application/json' }
        : { Accept: 'application/json' }
    });
    if (!res.ok) return { status: res.status, data: null };
    return { status: res.status, data: (await res.json()) as Record<string, unknown> };
  } catch {
    return { status: 0, data: null };
  }
}

export async function checkConnectionStatus(
  supabaseUrl: string,
  supabaseAnonKey: string,
  tmdbApiKey?: string
): Promise<ConnectionStatus> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();
  const cleanTmdbKey = (tmdbApiKey || '').trim();

  const supabasePromise: Promise<ServiceCheckResult> = (async () => {
    if (!baseUrl || !anonKey) {
      return { status: 'not_configured', detail: 'Non configuré' };
    }
    if (!isValidHttpUrl(baseUrl)) {
      return { status: 'error', detail: 'URL Supabase invalide' };
    }
    try {
      const res = await fetch(`${baseUrl}/rest/v1/films?select=id&limit=1`, {
        headers: buildSupabaseHeaders(anonKey, { Prefer: 'count=estimated' })
      });
      if (!res.ok) {
        return { status: 'error', detail: `Erreur HTTP ${res.status}` };
      }
      const total = parseContentRangeTotal(res.headers.get('content-range'));
      return {
        status: 'connected',
        detail: total ? `${total.toLocaleString('fr-FR')} fiches` : 'Connecté'
      };
    } catch {
      return { status: 'error', detail: 'Injoignable' };
    }
  })();

  const tmdbPromise: Promise<ServiceCheckResult> = (async () => {
    if (!cleanTmdbKey) {
      return { status: 'not_configured', detail: 'TVMaze actif' };
    }
    const check = await tmdbFetchJson('/configuration', cleanTmdbKey);
    if (check.status >= 200 && check.status < 300) {
      return { status: 'connected', detail: 'Connecté' };
    }
    return { status: 'error', detail: 'Indisponible' };
  })();

  const [supabase, tmdb] = await Promise.all([supabasePromise, tmdbPromise]);
  return { supabase, tmdb };
}

async function fetchTmdbMetadata(
  work: GroupedWork,
  apiKey: string
): Promise<{ poster_url: string; backdrop_url: string; synopsis: string; tmdb_id?: number } | null> {
  const preferredType = 'tv';
  const fallbackType = 'movie';

  const extract = (data: Record<string, unknown>) => {
    const posterPath = typeof data.poster_path === 'string' ? data.poster_path : '';
    const backdropPath = typeof data.backdrop_path === 'string' ? data.backdrop_path : '';
    const overview = typeof data.overview === 'string' ? data.overview : '';
    const id = typeof data.id === 'number' ? data.id : undefined;
    return {
      poster_url: posterPath ? `${TMDB_IMAGE_BASE}/w500${posterPath}` : '',
      backdrop_url: backdropPath ? `${TMDB_IMAGE_BASE}/w1280${backdropPath}` : '',
      synopsis: overview,
      tmdb_id: id
    };
  };

  if (work.tmdb_id) {
    const byPreferred = await tmdbFetchJson(`/${preferredType}/${work.tmdb_id}?language=fr-FR`, apiKey);
    const data =
      byPreferred.data ||
      (await tmdbFetchJson(`/${fallbackType}/${work.tmdb_id}?language=fr-FR`, apiKey)).data;
    if (data) return extract(data);
  }

  const candidates = buildTitleSearchCandidates(work.titre_serie, work.original_title);
  const yearParam =
    work.has_explicit_year && work.release_year > 1900
      ? `&first_air_date_year=${work.release_year}`
      : '';

  for (const title of candidates) {
    const encoded = encodeURIComponent(title);
    const endpoints: string[] = [];
    if (yearParam) {
      endpoints.push(`/search/${preferredType}?query=${encoded}${yearParam}&language=fr-FR&include_adult=false`);
    }
    endpoints.push(
      `/search/${preferredType}?query=${encoded}&language=fr-FR&include_adult=false`,
      `/search/multi?query=${encoded}&language=fr-FR&include_adult=false`,
      `/search/${preferredType}?query=${encoded}&include_adult=false`
    );

    for (const ep of endpoints) {
      const { data: res } = await tmdbFetchJson(ep, apiKey);
      const results = (
        Array.isArray(res?.results) ? (res?.results as Record<string, unknown>[]) : []
      ).filter(r => r.media_type !== 'person');
      const best =
        results.find(r => typeof r.poster_path === 'string' && r.poster_path) || results[0];
      if (best) return extract(best);
    }
  }

  return null;
}

async function fetchTvMazeMetadata(
  work: GroupedWork
): Promise<{ poster_url: string; backdrop_url: string; synopsis: string; rating?: number } | null> {
  const queryTitle = cleanTitleForSearch(work.original_title || work.titre_serie);
  if (!queryTitle) return null;

  try {
    const res = await fetch(
      `https://api.tvmaze.com/singlesearch/shows?q=${encodeURIComponent(queryTitle)}`,
      { headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      image?: { original?: string; medium?: string };
      summary?: string;
      rating?: { average?: number };
    };
    const poster = data.image?.original || data.image?.medium || '';
    if (!poster) return null;
    const score =
      typeof data.rating?.average === 'number' && data.rating.average > 0
        ? Math.round(data.rating.average * 10) / 10
        : undefined;
    return {
      poster_url: poster,
      backdrop_url: poster,
      synopsis: (data.summary || '').replace(/<[^>]*>/g, '').trim(),
      rating: score
    };
  } catch {
    return null;
  }
}

/**
 * Récupère l'affiche uniquement pour le drama actuellement ouvert en détail (éphémère).
 */
export async function fetchSingleWorkTmdbPoster(
  work: GroupedWork,
  tmdbApiKey?: string
): Promise<GroupedWork> {
  const cleanTmdbKey = (tmdbApiKey || '').trim();
  let poster = work.poster_url;
  let backdrop = work.backdrop_url;
  let synopsis = work.synopsis;
  let tmdbId = work.tmdb_id;
  let rating = work.rating;

  if (cleanTmdbKey) {
    const tmdb = await fetchTmdbMetadata(work, cleanTmdbKey);
    if (tmdb) {
      poster = poster || tmdb.poster_url;
      backdrop = backdrop || tmdb.backdrop_url;
      synopsis = synopsis || tmdb.synopsis;
      tmdbId = tmdbId || tmdb.tmdb_id;
    }
  }

  if (!poster) {
    const tvMaze = await fetchTvMazeMetadata(work);
    if (tvMaze) {
      poster = poster || tvMaze.poster_url;
      backdrop = backdrop || tvMaze.backdrop_url;
      synopsis = synopsis || tvMaze.synopsis;
      if (!rating && tvMaze.rating) rating = tvMaze.rating;
    }
  }

  if (!poster && !backdrop && !synopsis) return work;
  return {
    ...work,
    poster_url: poster,
    backdrop_url: backdrop || poster,
    synopsis,
    tmdb_id: tmdbId,
    rating
  };
}

interface DramaDiscoveryEntry {
  titles: string[];
  posterUrl: string;
  backdropUrl: string;
  rating?: number;
  year?: number;
}

export interface DiscoverySpotlight {
  popular: GroupedWork[];
  newest: GroupedWork[];
}

function matchDiscoveryItems(
  mediaList: DramaDiscoveryEntry[],
  works: GroupedWork[],
  limit: number,
  tag: 'popular' | 'new'
): GroupedWork[] {
  if (works.length === 0 || mediaList.length === 0) return [];

  const exactLookup = new Map<string, GroupedWork>();
  const indexedWorks = works.map(w => {
    const keys = [w.titre_serie, w.original_title || '']
      .map(normalizeMatchKey)
      .filter(Boolean);
    for (const k of keys) {
      if (!exactLookup.has(k)) exactLookup.set(k, w);
    }
    return { work: w, keys };
  });

  const matchedIds = new Set<string>();
  const results: GroupedWork[] = [];

  for (let i = 0; i < mediaList.length && results.length < limit; i++) {
    const item = mediaList[i];
    const candidates = item.titles
      .filter((s): s is string => Boolean(s && s.trim()))
      .map(normalizeMatchKey)
      .filter(k => k.length >= 3);

    let found: GroupedWork | undefined;
    for (const cand of candidates) {
      const exact = exactLookup.get(cand);
      if (exact && !matchedIds.has(exact.id)) {
        found = exact;
        break;
      }
    }

    if (!found) {
      for (const cand of candidates) {
        if (cand.length < 5) continue;
        const partial = indexedWorks.find(
          entry =>
            !matchedIds.has(entry.work.id) &&
            entry.keys.some(k => k.length >= 5 && (k.includes(cand) || cand.includes(k)))
        );
        if (partial) {
          found = partial.work;
          break;
        }
      }
    }

    if (found) {
      matchedIds.add(found.id);
      results.push({
        ...found,
        poster_url: item.posterUrl || found.poster_url,
        backdrop_url: item.backdropUrl || item.posterUrl || found.backdrop_url,
        rating: item.rating || found.rating,
        release_year: item.year || found.release_year,
        isPopular: tag === 'popular',
        isNew: tag === 'new',
        popularRank: results.length + 1
      });
    }
  }

  return results;
}

/**
 * Récupère les sections « Populaires » et « Nouveautés » dramas depuis TMDB (si configuré)
 * avec mise en cache de 6h, puis croise exclusivement avec le catalogue Supabase réel.
 */
export async function fetchDramaDiscoverySpotlight(
  works: GroupedWork[],
  tmdbApiKey?: string
): Promise<DiscoverySpotlight> {
  if (works.length === 0) return { popular: [], newest: [] };

  let popularFeed: DramaDiscoveryEntry[] = [];
  let newestFeed: DramaDiscoveryEntry[] = [];

  try {
    const rawCache = localStorage.getItem(DISCOVERY_CACHE_KEY);
    if (rawCache) {
      const parsed = JSON.parse(rawCache) as {
        savedAt: number;
        popular: DramaDiscoveryEntry[];
        newest: DramaDiscoveryEntry[];
      };
      if (
        Date.now() - parsed.savedAt < DISCOVERY_TTL_MS &&
        Array.isArray(parsed.popular) &&
        Array.isArray(parsed.newest)
      ) {
        popularFeed = parsed.popular;
        newestFeed = parsed.newest;
      }
    }
  } catch {
    // Ignorer cache invalide
  }

  const cleanTmdbKey = (tmdbApiKey || '').trim();
  if (popularFeed.length === 0 && newestFeed.length === 0 && cleanTmdbKey) {
    try {
      const [popRes, newRes] = await Promise.all([
        tmdbFetchJson(
          '/discover/tv?with_genres=18&with_origin_country=KR|JP|CN|TW|TH&sort_by=popularity.desc&language=fr-FR',
          cleanTmdbKey
        ),
        tmdbFetchJson(
          '/discover/tv?with_genres=18&with_origin_country=KR|JP|CN|TW|TH&sort_by=first_air_date.desc&vote_count.gte=20&language=fr-FR',
          cleanTmdbKey
        )
      ]);
      const toEntries = (data: Record<string, unknown> | null): DramaDiscoveryEntry[] => {
        const list = Array.isArray(data?.results) ? (data?.results as Record<string, unknown>[]) : [];
        return list.map(r => {
          const posterPath = typeof r.poster_path === 'string' ? r.poster_path : '';
          const backdropPath = typeof r.backdrop_path === 'string' ? r.backdrop_path : '';
          const firstAir = typeof r.first_air_date === 'string' ? r.first_air_date : '';
          const year = firstAir ? Number(firstAir.slice(0, 4)) : undefined;
          const vote =
            typeof r.vote_average === 'number' && r.vote_average > 0
              ? Math.round(r.vote_average * 10) / 10
              : undefined;
          return {
            titles: [
              typeof r.name === 'string' ? r.name : '',
              typeof r.original_name === 'string' ? r.original_name : ''
            ].filter(Boolean),
            posterUrl: posterPath ? `${TMDB_IMAGE_BASE}/w500${posterPath}` : '',
            backdropUrl: backdropPath ? `${TMDB_IMAGE_BASE}/w1280${backdropPath}` : '',
            rating: vote,
            year: year && Number.isFinite(year) ? year : undefined
          };
        });
      };
      popularFeed = toEntries(popRes.data);
      newestFeed = toEntries(newRes.data);
      if (popularFeed.length > 0 || newestFeed.length > 0) {
        try {
          localStorage.setItem(
            DISCOVERY_CACHE_KEY,
            JSON.stringify({ savedAt: Date.now(), popular: popularFeed, newest: newestFeed })
          );
        } catch {
          // Ignorer quota storage
        }
      }
    } catch {
      // Hors-ligne ou TMDB indisponible : classement sur le catalogue réel uniquement
    }
  }

  let popular = matchDiscoveryItems(popularFeed, works, 16, 'popular');
  let newest = matchDiscoveryItems(newestFeed, works, 16, 'new');

  if (popular.length < 8) {
    const used = new Set(popular.map(w => w.id));
    const fallbackPop = [...works]
      .filter(w => !used.has(w.id))
      .sort(
        (a, b) =>
          (a.popularRank ?? 999) - (b.popularRank ?? 999) ||
          b.rating - a.rating ||
          b.seasons.length - a.seasons.length
      )
      .slice(0, 16 - popular.length)
      .map((w, idx) => ({
        ...stripVisualAssetsForHome(w),
        isPopular: true,
        popularRank: popular.length + idx + 1
      }));
    popular = [...popular, ...fallbackPop];
  }

  if (newest.length < 8) {
    const used = new Set(newest.map(w => w.id));
    const fallbackNew = [...works]
      .filter(w => !used.has(w.id))
      .sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0) || b.release_year - a.release_year)
      .slice(0, 16 - newest.length)
      .map(w => ({ ...stripVisualAssetsForHome(w), isNew: true }));
    newest = [...newest, ...fallbackNew];
  }

  return { popular, newest };
}

export const fetchAnimeDiscoverySpotlight = fetchDramaDiscoverySpotlight;

export interface CatalogPageResult {
  works: GroupedWork[];
  hasMore: boolean;
  nextOffset: number;
  totalEstimate?: number;
}

/**
 * Synchronise tous les titres disponibles de A à Z depuis Supabase (zéro affiche sur l'accueil).
 * Lève une erreur explicite si Supabase est mal configuré ou inaccessible.
 */
export async function fetchFullCatalogAtoZ(
  supabaseUrl: string,
  supabaseAnonKey: string,
  onProgress?: (loadedTitles: number) => void
): Promise<GroupedWork[]> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();
  if (!baseUrl || !anonKey) {
    return [];
  }
  if (!isValidHttpUrl(baseUrl)) {
    throw new Error('URL Supabase invalide. Vérifiez VITE_SUPABASE_URL.');
  }

  let accumulated: GroupedWork[] = [];
  const pageSize = 1000;

  const fetchPagedTitleSource = async (
    relationName: string,
    maxPages: number,
    required: boolean
  ): Promise<boolean> => {
    let loadedAny = false;
    let useWildcardSelect = false;

    for (let page = 0; page < maxPages; page++) {
      const offset = page * pageSize;
      const buildUrl = (wildcard: boolean) =>
        wildcard
          ? `${baseUrl}/rest/v1/${relationName}?select=*&offset=${offset}&limit=${pageSize}`
          : `${baseUrl}/rest/v1/${relationName}?select=${CATALOG_TITLE_FIELDS}&order=titre_serie.asc.nullslast,titre.asc&offset=${offset}&limit=${pageSize}`;

      let res: Response;
      try {
        res = await fetch(buildUrl(useWildcardSelect), {
          headers: buildSupabaseHeaders(anonKey)
        });
      } catch {
        if (required) {
          throw new Error('Impossible de joindre Supabase. Vérifiez VITE_SUPABASE_URL et votre connexion.');
        }
        return false;
      }

      if (res.status === 400 && !useWildcardSelect) {
        useWildcardSelect = true;
        try {
          res = await fetch(buildUrl(true), {
            headers: buildSupabaseHeaders(anonKey)
          });
        } catch {
          if (required) {
            throw new Error('Impossible de joindre Supabase. Vérifiez VITE_SUPABASE_URL et votre connexion.');
          }
          return false;
        }
      }

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          const detail = await readSupabaseErrorHint(res);
          throw new Error(formatSupabaseHttpError(res.status, detail));
        }
        if (!required && res.status === 404) {
          return false;
        }
        if (required) {
          const detail = await readSupabaseErrorHint(res);
          throw new Error(formatSupabaseHttpError(res.status, detail));
        }
        return false;
      }

      const rows = (await res.json()) as RawFilmRow[];
      if (page === 0 && rows.length === 0) {
        return false;
      }
      loadedAny = true;
      const grouped = groupSupabaseCatalog(rows, []).map(w =>
        stripVisualAssetsForHome({ ...w, type: w.type || 'drama' })
      );
      accumulated = mergeGroupedWorks(accumulated, grouped);
      onProgress?.(accumulated.length);
      if (rows.length < pageSize) break;
    }
    return loadedAny;
  };

  // 1. Vue matérialisée ultra-légère -> 2. Vue SQL -> 3. Table films (obligatoire si vues absentes/vides)
  let loaded = await fetchPagedTitleSource('catalogue_titles_mv', 50, false);
  if (!loaded) {
    loaded = await fetchPagedTitleSource('catalogue_series', 50, false);
  }
  if (!loaded) {
    await fetchPagedTitleSource('films', 60, true);
  }

  return sortWorksAtoZ(accumulated.map(stripVisualAssetsForHome));
}

/**
 * Synchronisation différentielle (delta) : ne télécharge que les titres ajoutés après `sinceTimestampMs`
 * afin de consommer un minimum de bande passante lors des actualisations manuelles.
 */
export async function fetchCatalogDeltaSince(
  supabaseUrl: string,
  supabaseAnonKey: string,
  sinceTimestampMs: number,
  existingWorks: GroupedWork[]
): Promise<{ works: GroupedWork[]; addedRows: number } | null> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();
  if (!baseUrl || !anonKey || !sinceTimestampMs || existingWorks.length === 0) {
    return null;
  }

  // Reculer de 5 minutes par sécurité pour ne rater aucun ajout en bordure de synchro
  const safeSinceIso = new Date(Math.max(0, sinceTimestampMs - 5 * 60 * 1000)).toISOString();
  try {
    const res = await fetch(
      `${baseUrl}/rest/v1/films?select=${CATALOG_TITLE_FIELDS}&date_ajout=gte.${encodeURIComponent(safeSinceIso)}&order=titre_serie.asc.nullslast,titre.asc&limit=1000`,
      { headers: buildSupabaseHeaders(anonKey) }
    );
    if (!res.ok) return null;

    const rows = (await res.json()) as RawFilmRow[];
    if (rows.length === 0) {
      return { works: existingWorks, addedRows: 0 };
    }

    const deltaWorks = groupSupabaseCatalog(rows, []).map(w =>
      stripVisualAssetsForHome({ ...w, type: w.type || 'drama' })
    );
    const merged = sortWorksAtoZ(
      mergeGroupedWorks(existingWorks, deltaWorks).map(stripVisualAssetsForHome)
    );
    return { works: merged, addedRows: rows.length };
  } catch {
    return null;
  }
}

export async function searchRemoteCatalog(
  supabaseUrl: string,
  supabaseAnonKey: string,
  query: string
): Promise<GroupedWork[]> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();
  const clean = query.trim();
  if (clean.length < 2 || !baseUrl || !anonKey || !isValidHttpUrl(baseUrl)) {
    return [];
  }

  try {
    const pattern = `*${clean.replace(/[(),*]/g, ' ').trim()}*`;
    const orExpr = encodeURIComponent(`(titre_serie.ilike.${pattern},titre.ilike.${pattern})`);

    let res = await fetch(
      `${baseUrl}/rest/v1/films?select=${LIGHTWEIGHT_FILM_FIELDS}&or=${orExpr}&order=titre_serie.asc.nullslast,titre.asc&limit=400`,
      {
        headers: buildSupabaseHeaders(anonKey)
      }
    );
    if (res.status === 400) {
      res = await fetch(
        `${baseUrl}/rest/v1/films?select=*&or=${orExpr}&limit=400`,
        {
          headers: buildSupabaseHeaders(anonKey)
        }
      );
    }
    if (!res.ok) return [];

    const rows = (await res.json()) as RawFilmRow[];
    return sortWorksAtoZ(
      groupSupabaseCatalog(rows, []).map(w => stripVisualAssetsForHome({ ...w, type: w.type || 'drama' }))
    );
  } catch {
    return [];
  }
}

export async function hydrateWorkEpisodesOnly(
  supabaseUrl: string,
  supabaseAnonKey: string,
  work: GroupedWork
): Promise<GroupedWork> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();

  if (!baseUrl || !anonKey || !isValidHttpUrl(baseUrl)) {
    return work;
  }

  let rows: RawFilmRow[] = [];
  const quotedTitle = quotePostgrestValue(work.titre_serie);
  const exactOrExpr = encodeURIComponent(`(titre_serie.eq.${quotedTitle},titre.eq.${quotedTitle})`);

  try {
    let useWildcard = false;
    for (let page = 0; page < 5; page++) {
      const offset = page * 1000;
      const buildExactUrl = (wildcard: boolean) =>
        wildcard
          ? `${baseUrl}/rest/v1/films?select=*&or=${exactOrExpr}&offset=${offset}&limit=1000`
          : `${baseUrl}/rest/v1/films?select=${LIGHTWEIGHT_FILM_FIELDS}&or=${exactOrExpr}&order=cle_tri.asc&offset=${offset}&limit=1000`;

      let res = await fetch(buildExactUrl(useWildcard), {
        headers: buildSupabaseHeaders(anonKey)
      });
      if (res.status === 400 && !useWildcard) {
        useWildcard = true;
        res = await fetch(buildExactUrl(true), {
          headers: buildSupabaseHeaders(anonKey)
        });
      }
      if (!res.ok) break;
      const batch = (await res.json()) as RawFilmRow[];
      rows.push(...batch);
      if (batch.length < 1000) break;
    }

    if (rows.length === 0) {
      const cleanTitle = work.titre_serie.replace(/[(),*]/g, ' ').trim();
      const orExpr = encodeURIComponent(
        `(titre_serie.ilike.*${cleanTitle}*,titre.ilike.*${cleanTitle}*)`
      );
      let res = await fetch(
        `${baseUrl}/rest/v1/films?select=${LIGHTWEIGHT_FILM_FIELDS}&or=${orExpr}&order=cle_tri.asc&limit=1000`,
        { headers: buildSupabaseHeaders(anonKey) }
      );
      if (res.status === 400) {
        res = await fetch(
          `${baseUrl}/rest/v1/films?select=*&or=${orExpr}&limit=1000`,
          { headers: buildSupabaseHeaders(anonKey) }
        );
      }
      if (res.ok) {
        rows = (await res.json()) as RawFilmRow[];
      }
    }
  } catch {
    // Échec réseau
  }

  let baseWork: GroupedWork = stripVisualAssetsForHome({ ...work, type: work.type || 'drama' });
  if (rows.length > 0) {
    const grouped = groupSupabaseCatalog(rows, []);
    const matching =
      grouped.find(
        w => w.id === work.id || w.titre_serie.toLowerCase() === work.titre_serie.toLowerCase()
      ) || grouped[0];
    if (matching) {
      baseWork = stripVisualAssetsForHome({
        ...matching,
        type: matching.type || 'drama',
        synopsis: matching.synopsis || work.synopsis,
        tmdb_id: matching.tmdb_id ?? work.tmdb_id,
        episodesCached: true
      });
    }
  }

  const firstSeason = baseWork.seasons[0] || 1;
  const firstSeasonHead = baseWork.episodes
    .filter(ep => ep.saison === firstSeason)
    .slice(0, 30);
  const preloadedEpisodeKeys = new Set(firstSeasonHead.map(ep => ep.key));
  const targetFilmIds = Array.from(
    new Set(firstSeasonHead.flatMap(ep => ep.sourceFilmIds))
  );

  let lecteurRows: RawLecteurRow[] = [];
  if (targetFilmIds.length > 0) {
    lecteurRows = await fetchLecteursForFilmIds(baseUrl, anonKey, targetFilmIds);
  }

  if (lecteurRows.length > 0 && rows.length > 0) {
    const grouped = groupSupabaseCatalog(rows, lecteurRows);
    const regrouped =
      grouped.find(
        w => w.id === baseWork.id || w.titre_serie.toLowerCase() === baseWork.titre_serie.toLowerCase()
      ) || grouped[0];
    if (regrouped) {
      baseWork = stripVisualAssetsForHome({
        ...regrouped,
        type: regrouped.type || 'drama',
        synopsis: regrouped.synopsis || baseWork.synopsis,
        tmdb_id: regrouped.tmdb_id ?? baseWork.tmdb_id,
        episodesCached: true,
        episodes: regrouped.episodes.map(ep =>
          preloadedEpisodeKeys.has(ep.key)
            ? { ...ep, lecteursLoaded: true }
            : { ...ep, lecteursLoaded: false }
        )
      });
    }
  }

  return {
    ...baseWork,
    type: baseWork.type || 'drama',
    episodesCached: true
  };
}

export async function fetchLecteursForFilmIds(
  supabaseUrl: string,
  supabaseAnonKey: string,
  filmIds: string[]
): Promise<RawLecteurRow[]> {
  const baseUrl = normalizeSupabaseUrl(supabaseUrl);
  const anonKey = supabaseAnonKey.trim();
  const cleanIds = Array.from(new Set(filmIds.map(id => id.trim()).filter(Boolean)));
  if (cleanIds.length === 0 || !baseUrl || !anonKey || !isValidHttpUrl(baseUrl)) {
    return [];
  }

  const cacheKey = [...cleanIds].sort().join(',');
  const cached = LECTEURS_MEM_CACHE.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < LECTEURS_TTL_MS) {
    return cached.rows;
  }

  const allLecteurs: RawLecteurRow[] = [];
  let useWildcard = false;
  try {
    for (let i = 0; i < cleanIds.length; i += 50) {
      const chunk = cleanIds.slice(i, i + 50);
      const inList = formatInFilterList(chunk);
      if (!inList) continue;

      const buildUrl = (wildcard: boolean) =>
        `${baseUrl}/rest/v1/lecteurs?select=${wildcard ? '*' : LIGHTWEIGHT_LECTEUR_FIELDS}&film_id=in.(${encodeURIComponent(inList)})&limit=1000`;

      let res = await fetch(buildUrl(useWildcard), { headers: buildSupabaseHeaders(anonKey) });
      if (res.status === 400 && !useWildcard) {
        useWildcard = true;
        res = await fetch(buildUrl(true), { headers: buildSupabaseHeaders(anonKey) });
      }
      if (res.ok) {
        const batch = (await res.json()) as RawLecteurRow[];
        allLecteurs.push(...batch);
      }
    }
  } catch {
    // Ignorer
  }

  if (allLecteurs.length > 0) {
    LECTEURS_MEM_CACHE.set(cacheKey, { fetchedAt: Date.now(), rows: allLecteurs });
  }
  return allLecteurs;
}

export function isDirectMediaUrl(url: string): boolean {
  const lower = url.trim().toLowerCase();
  return (
    lower.startsWith('blob:') ||
    /\.(m3u8|mpd|mp4|webm|m4v)(\?.*)?$/i.test(lower) ||
    lower.includes('.m3u8') ||
    lower.includes('.mpd') ||
    lower.includes('.mp4')
  );
}

export { smartSearchWorks };
