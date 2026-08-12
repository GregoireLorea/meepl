import { XMLParser } from 'npm:fast-xml-parser@4.5.0';
import { createClient } from 'npm:@supabase/supabase-js@2.112.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
});

type BggGame = {
  bggId: number;
  name: string;
  year: number | null;
  thumbnail: string | null;
  minPlayers: number | null;
  maxPlayers: number | null;
  playingTime: number | null;
  rating: number | null;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const { query, mode } = await request.json();
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

    if (mode === 'hot') return await hotGames(admin);

    const term = String(query ?? '').trim();
    if (term.length < 2 || term.length > 80) {
      return Response.json({ error: 'Recherche invalide' }, { status: 400, headers: corsHeaders });
    }

    const { data: cached } = await admin
      .from('games')
      .select('*')
      .ilike('name', `%${term}%`)
      .order('average_rating', { ascending: false })
      .limit(12);

    if (cached?.length) return Response.json({ games: cached.map(toResponse) }, { headers: corsHeaders });

    const searchResponse = await fetch(
      `https://boardgamegeek.com/xmlapi2/search?type=boardgame&query=${encodeURIComponent(term)}`,
      { headers: bggHeaders() },
    );

    if (!searchResponse.ok) throw new Error(`BGG a repondu ${searchResponse.status}`);

    const searchData = parseXml(await searchResponse.text());
    const ids = asArray(searchData.items?.item)
      .slice(0, 12)
      .map((item) => String(item['@_id'] ?? ''))
      .filter(Boolean);

    if (!ids.length) return Response.json({ games: [] }, { headers: corsHeaders });

    const games = await fetchDetails(ids);
    await admin.from('games').upsert(games.map(toDatabase), { onConflict: 'bgg_id' });

    return Response.json({ games }, { headers: corsHeaders });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : 'Erreur catalogue' },
      { status: 502, headers: corsHeaders },
    );
  }
});

async function hotGames(admin: ReturnType<typeof createClient>) {
  const { data: cached } = await admin
    .from('bgg_hot_games')
    .select('position, refreshed_at, games(*)')
    .order('position');

  const latest = cached?.[0]?.refreshed_at ? new Date(cached[0].refreshed_at).getTime() : 0;
  if (cached?.length && Date.now() - latest < 1000 * 60 * 60 * 12) {
    return Response.json(
      { games: cached.map((row) => toResponse(row.games as Record<string, unknown>)) },
      { headers: corsHeaders },
    );
  }

  const hotResponse = await fetch('https://boardgamegeek.com/xmlapi2/hot?type=boardgame', { headers: bggHeaders() });
  if (!hotResponse.ok) throw new Error(`BGG a repondu ${hotResponse.status}`);

  const hotData = parseXml(await hotResponse.text());
  const ids = asArray(hotData.items?.item)
    .slice(0, 12)
    .map((item) => String(item['@_id'] ?? ''))
    .filter(Boolean);

  if (!ids.length) return Response.json({ games: [] }, { headers: corsHeaders });

  const games = await fetchDetails(ids);
  await admin.from('games').upsert(games.map(toDatabase), { onConflict: 'bgg_id' });
  await admin.from('bgg_hot_games').upsert(
    games.map((game, index) => ({
      position: index + 1,
      bgg_id: game.bggId,
      refreshed_at: new Date().toISOString(),
    })),
    { onConflict: 'position' },
  );

  return Response.json({ games }, { headers: corsHeaders });
}

async function fetchDetails(ids: string[]) {
  const detailResponse = await fetch(`https://boardgamegeek.com/xmlapi2/thing?id=${ids.join(',')}&stats=1`, {
    headers: bggHeaders(),
  });

  if (detailResponse.status === 202) return [] as BggGame[];
  if (!detailResponse.ok) throw new Error(`BGG a repondu ${detailResponse.status}`);

  const detailData = parseXml(await detailResponse.text());
  return asArray(detailData.items?.item).map(toBggGame);
}

function parseXml(xml: string): Record<string, any> {
  return xmlParser.parse(xml) as Record<string, any>;
}

function toBggGame(item: Record<string, any>): BggGame {
  return {
    bggId: Number(item['@_id']),
    name: primaryName(item) ?? 'Sans titre',
    year: numberValue(item, 'yearpublished'),
    thumbnail: textValue(item.thumbnail),
    minPlayers: numberValue(item, 'minplayers'),
    maxPlayers: numberValue(item, 'maxplayers'),
    playingTime: numberValue(item, 'playingtime'),
    rating: numberValue(item.statistics?.ratings, 'average'),
  };
}

function primaryName(item: Record<string, any>) {
  const names = asArray(item.name);
  const primary = names.find((name) => name?.['@_type'] === 'primary') ?? names[0];
  return typeof primary?.['@_value'] === 'string' ? primary['@_value'] : null;
}

function numberValue(parent: Record<string, any> | undefined, key: string) {
  const raw = parent?.[key]?.['@_value'];
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function textValue(value: unknown) {
  if (typeof value === 'string') return value;
  if (typeof value === 'object' && value && '#text' in value) return String((value as Record<string, unknown>)['#text']);
  return null;
}

function asArray<T>(value: T | T[] | undefined | null) {
  if (!value) return [] as T[];
  return Array.isArray(value) ? value : [value];
}

function bggHeaders() {
  const token = Deno.env.get('BGG_APPLICATION_TOKEN');
  if (!token) throw new Error('Le secret BGG_APPLICATION_TOKEN n est pas configure.');
  return { Authorization: `Bearer ${token}`, 'User-Agent': 'Meepl board-game catalog' };
}

function toResponse(game: Record<string, unknown>): BggGame {
  return {
    bggId: game.bgg_id as number,
    name: game.name as string,
    year: game.year_published as number | null,
    thumbnail: game.thumbnail_url as string | null,
    minPlayers: game.min_players as number | null,
    maxPlayers: game.max_players as number | null,
    playingTime: game.playing_time as number | null,
    rating: game.average_rating as number | null,
  };
}

function toDatabase(game: BggGame) {
  return {
    bgg_id: game.bggId,
    name: game.name,
    year_published: game.year,
    thumbnail_url: game.thumbnail,
    min_players: game.minPlayers,
    max_players: game.maxPlayers,
    playing_time: game.playingTime,
    average_rating: game.rating,
    bgg_updated_at: new Date().toISOString(),
  };
}
