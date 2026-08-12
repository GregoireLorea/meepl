import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { isSupabaseConfigured } from '../lib/supabase';
import { CatalogGame, getPopularBoardGames, searchBoardGames } from '../services/catalog';

type Props = {
  collectionIds?: number[];
  wishlistIds?: number[];
  onAddOwned: (game: CatalogGame) => void;
  onAddWishlist: (game: CatalogGame) => void;
  onOpenGame: (game: CatalogGame) => void;
};

export function CatalogSearch({ collectionIds = [], wishlistIds = [], onAddOwned, onAddWishlist, onOpenGame }: Props) {
  const [query, setQuery] = useState('');
  const [games, setGames] = useState<CatalogGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    setLoading(true);
    getPopularBoardGames()
      .then((popularGames) => {
        setGames(popularGames);
        setMessage('');
      })
      .catch(() => setMessage('Le catalogue BGG est indisponible pour le moment.'))
      .finally(() => setLoading(false));
  }, []);

  async function search() {
    const term = query.trim();
    if (term.length < 2) {
      setMessage('Entre au moins 2 caracteres.');
      return;
    }
    if (!isSupabaseConfigured) {
      setMessage('Ajoute les cles Supabase dans .env pour activer BGG.');
      return;
    }
    setLoading(true);
    setMessage('');
    try {
      const results = await searchBoardGames(term);
      setGames(results);
      if (!results.length) setMessage('Aucun jeu trouve sur BGG.');
    } catch {
      setMessage('Recherche indisponible. Reessaie dans quelques secondes.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Catalogue BoardGameGeek</Text>
      <Text style={styles.subtitle}>Ajoute un jeu a ta collection ou garde-le dans ta wishlist.</Text>

      <View style={styles.searchRow}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Ex. Spirit Island"
          placeholderTextColor="#829088"
          returnKeyType="search"
          onSubmitEditing={search}
          style={styles.input}
        />
        <Pressable onPress={search} style={styles.button} accessibilityLabel="Rechercher sur BoardGameGeek">
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="search" size={20} color="#FFFFFF" />}
        </Pressable>
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}

      {games.map((game) => {
        const owned = collectionIds.includes(game.bggId);
        const wished = wishlistIds.includes(game.bggId);
        return (
          <Pressable key={game.bggId} style={styles.result} onPress={() => onOpenGame(game)}>
            {game.thumbnail ? <Image source={{ uri: game.thumbnail }} style={styles.thumbnail} /> : <View style={styles.thumbnail} />}
            <View style={styles.copy}>
              <Text numberOfLines={2} style={styles.name}>{game.name}</Text>
              <Text style={styles.meta}>{gameMeta(game)}</Text>
              {game.rating ? <Text style={styles.rating}>BGG {game.rating.toFixed(1)}/10</Text> : null}
            </View>
            <View style={styles.actions}>
              <Pressable onPress={() => onAddWishlist(game)} style={[styles.iconButton, wished && styles.secondaryDone]} accessibilityLabel="Ajouter a la wishlist">
                <Ionicons name={wished ? 'heart' : 'heart-outline'} size={18} color={wished ? '#D2524B' : '#237258'} />
              </Pressable>
              <Pressable onPress={() => onAddOwned(game)} style={[styles.iconButton, styles.ownedButton, owned && styles.ownedDone]} accessibilityLabel="Ajouter a la collection">
                <Ionicons name={owned ? 'checkmark' : 'add'} size={19} color={owned ? '#237258' : '#FFFFFF'} />
              </Pressable>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function gameMeta(game: CatalogGame) {
  return [
    game.year,
    game.minPlayers && game.maxPlayers ? `${game.minPlayers}-${game.maxPlayers} joueurs` : null,
    game.playingTime ? `${game.playingTime} min` : null,
  ].filter(Boolean).join(' · ');
}

const styles = StyleSheet.create({
  container: { marginTop: 20 },
  title: { color: '#19362B', fontSize: 19, fontWeight: '800' },
  subtitle: { color: '#728079', fontSize: 12, marginTop: 4, lineHeight: 17 },
  searchRow: { flexDirection: 'row', gap: 8, marginTop: 13 },
  input: { flex: 1, height: 46, paddingHorizontal: 14, borderRadius: 13, backgroundColor: '#FFFFFF', color: '#19362B', fontSize: 14 },
  button: { width: 46, height: 46, borderRadius: 13, backgroundColor: '#237258', alignItems: 'center', justifyContent: 'center' },
  message: { color: '#728079', fontSize: 12, marginTop: 9 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: '#FFFFFF', padding: 10, borderRadius: 14, marginTop: 9 },
  thumbnail: { width: 52, height: 52, borderRadius: 9, backgroundColor: '#DCE2DA' },
  copy: { flex: 1 },
  name: { color: '#19362B', fontSize: 14, fontWeight: '800' },
  meta: { color: '#728079', fontSize: 11, marginTop: 3 },
  rating: { color: '#237258', fontSize: 11, fontWeight: '800', marginTop: 4 },
  actions: { flexDirection: 'row', gap: 7 },
  iconButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#EEF4EF', alignItems: 'center', justifyContent: 'center' },
  ownedButton: { backgroundColor: '#237258' },
  ownedDone: { backgroundColor: '#E4F0E8', borderWidth: 1, borderColor: '#B9D7C7' },
  secondaryDone: { backgroundColor: '#F8E8E7' },
});
