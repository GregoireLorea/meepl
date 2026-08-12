import { supabase } from '../lib/supabase';

export type CatalogGame = {
  bggId: number;
  name: string;
  year: number | null;
  thumbnail: string | null;
  minPlayers: number | null;
  maxPlayers: number | null;
  playingTime: number | null;
  rating: number | null;
};

export async function searchBoardGames(query: string): Promise<CatalogGame[]> {
  if (!supabase) {
    throw new Error('Supabase n’est pas encore configuré.');
  }

  const { data, error } = await supabase.functions.invoke('bgg-search', {
    body: { query },
  });

  if (error) throw error;
  return data.games as CatalogGame[];
}

export async function getPopularBoardGames(): Promise<CatalogGame[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.functions.invoke('bgg-search', {
    body: { mode: 'hot' },
  });

  if (error) throw error;
  return data.games as CatalogGame[];
}
