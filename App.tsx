import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import type { Session } from '@supabase/supabase-js';

import { CatalogSearch } from './components/CatalogSearch';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { CatalogGame } from './services/catalog';

type Tab = 'Accueil' | 'Collection' | 'Parties' | 'Amis' | 'Profil';
type CollectionStatus = 'owned' | 'wishlist';
type CollectionEntry = { game: CatalogGame; status: CollectionStatus; rating: number | null; review: string; addedAt: string };
type GameSession = { id: string; game: CatalogGame; players: string[]; winner: string; date: string };
type Challenge = { id: string; game: CatalogGame; friend: string; scheduledFor: string; location: string; status: 'planned' | 'accepted' | 'completed' };
type Message = { id: string; fromMe: boolean; author: string; body: string; createdAt: string; friendId: string };
type Friend = {
  id: string;
  name: string;
  handle: string;
  status: 'online' | 'offline';
  favoriteGame: string;
  winRate: number;
  gamesTogether: number;
  lastPlayed: string;
};

const tabs: [Tab, keyof typeof Ionicons.glyphMap][] = [
  ['Accueil', 'home-outline'],
  ['Collection', 'library-outline'],
  ['Parties', 'game-controller-outline'],
  ['Amis', 'people-outline'],
  ['Profil', 'person-circle-outline'],
];

const defaultPlayers = ['Gregoire', 'Alex', 'Manon', 'Lea'];

const friendsSeed: Friend[] = [
  { id: 'alex', name: 'Alex', handle: '@alex', status: 'online', favoriteGame: 'Brass: Birmingham', winRate: 42, gamesTogether: 18, lastPlayed: 'Dune: Imperium' },
  { id: 'manon', name: 'Manon', handle: '@manon', status: 'online', favoriteGame: 'Ark Nova', winRate: 61, gamesTogether: 12, lastPlayed: 'Cascadia' },
  { id: 'lea', name: 'Lea', handle: '@lea', status: 'offline', favoriteGame: 'Wingspan', winRate: 48, gamesTogether: 7, lastPlayed: 'Azul' },
];

const brass: CatalogGame = {
  bggId: 224517,
  name: 'Brass: Birmingham',
  year: 2018,
  thumbnail: 'https://cf.geekdo-images.com/x3zxjr-Vw5iU4yDPg70Jgw__small/img/o18rjEemoWaVru9Y2TyPwuIaRfE=/fit-in/200x150/filters:strip_icc()/pic3490053.jpg',
  minPlayers: 2,
  maxPlayers: 4,
  playingTime: 120,
  rating: 8.6,
};

const starterCollection: CollectionEntry[] = [
  {
    game: brass,
    status: 'owned',
    rating: 9,
    review: 'Tendu, elegant, parfait quand tout le monde connait les regles.',
    addedAt: new Date().toISOString(),
  },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('Accueil');
  const [collection, setCollection] = useState<CollectionEntry[]>(starterCollection);
  const [sessions, setSessions] = useState<GameSession[]>([
    { id: 'session-1', game: brass, players: defaultPlayers, winner: 'Gregoire', date: 'Ce soir - 20:00' },
  ]);
  const [challenges, setChallenges] = useState<Challenge[]>([
    { id: 'challenge-1', game: brass, friend: 'Alex', scheduledFor: 'Vendredi - 20:30', location: 'Chez Gregoire', status: 'planned' },
  ]);
  const [messages, setMessages] = useState<Message[]>([
    { id: 'm1', friendId: 'alex', fromMe: false, author: 'Alex', body: 'Partant pour une revanche vendredi ?', createdAt: '18:12' },
    { id: 'm2', friendId: 'alex', fromMe: true, author: 'Gregoire', body: 'Oui, je prepare Brass. Cette fois je garde le charbon sous controle.', createdAt: '18:14' },
    { id: 'm3', friendId: 'manon', fromMe: false, author: 'Manon', body: 'Je veux tester Ark Nova avec les nouvelles cartes.', createdAt: 'hier' },
  ]);
  const [selectedGame, setSelectedGame] = useState<CatalogGame | null>(null);
  const [selectedFriend, setSelectedFriend] = useState<Friend | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  const owned = collection.filter((entry) => entry.status === 'owned');
  const wishlist = collection.filter((entry) => entry.status === 'wishlist');
  const ownedIds = owned.map((entry) => entry.game.bggId);
  const wishlistIds = wishlist.map((entry) => entry.game.bggId);
  const stats = useMemo(() => buildStats(owned, wishlist, sessions, challenges), [owned, wishlist, sessions, challenges]);
  const displayName = session?.user.user_metadata?.display_name || session?.user.email?.split('@')[0] || 'Gregoire';

  function addToLibrary(game: CatalogGame, status: CollectionStatus) {
    setCollection((current) => {
      const existing = current.find((entry) => entry.game.bggId === game.bggId);
      if (!existing) return [{ game, status, rating: null, review: '', addedAt: new Date().toISOString() }, ...current];
      return current.map((entry) => entry.game.bggId === game.bggId ? { ...entry, status } : entry);
    });
  }

  function saveReview(game: CatalogGame, rating: number, review: string) {
    setCollection((current) => {
      const nextEntry = { game, status: 'owned' as const, rating, review, addedAt: new Date().toISOString() };
      const exists = current.some((entry) => entry.game.bggId === game.bggId);
      if (!exists) return [nextEntry, ...current];
      return current.map((entry) => entry.game.bggId === game.bggId ? { ...entry, status: 'owned', rating, review } : entry);
    });
  }

  function addSession(game: CatalogGame, players: string[], winner: string) {
    const cleanPlayers = players.map((player) => player.trim()).filter(Boolean);
    if (!cleanPlayers.length) cleanPlayers.push(displayName);
    setSessions((current) => [{
      id: `session-${Date.now()}`,
      game,
      players: cleanPlayers,
      winner: winner.trim() || cleanPlayers[0],
      date: 'Aujourdhui',
    }, ...current]);
    addToLibrary(game, 'owned');
    setTab('Parties');
  }

  function addChallenge(game: CatalogGame, friend: string, scheduledFor: string, location: string) {
    setChallenges((current) => [{
      id: `challenge-${Date.now()}`,
      game,
      friend: friend.trim() || friendsSeed[0].name,
      scheduledFor: scheduledFor.trim() || 'Cette semaine',
      location: location.trim() || 'A definir',
      status: 'planned',
    }, ...current]);
    addToLibrary(game, 'owned');
    setTab('Parties');
  }

  function quickPlanWithFriend(friend: Friend) {
    addChallenge(owned[0]?.game ?? brass, friend.name, 'Samedi - 20:00', 'A definir');
    setSelectedFriend(null);
  }

  function sendMessage(friendId: string, body: string) {
    const clean = body.trim();
    if (!clean) return;
    setMessages((current) => [{
      id: `message-${Date.now()}`,
      friendId,
      fromMe: true,
      author: displayName,
      body: clean,
      createdAt: 'maintenant',
    }, ...current]);
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <StatusBar style="dark" />
        <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <View>
              <Text style={styles.kicker}>{tab.toUpperCase()}</Text>
              <Text style={styles.title}>{tab === 'Accueil' ? 'A ta table' : tab}</Text>
            </View>
            <Pressable style={styles.avatar} onPress={() => setTab('Profil')} accessibilityLabel="Ouvrir le profil">
              <Text style={styles.avatarText}>{displayName.slice(0, 1).toUpperCase()}</Text>
            </Pressable>
          </View>

          {tab === 'Accueil' && <Home stats={stats} nextSession={sessions[0]} nextChallenge={challenges[0]} recentGame={owned[0]} onBrowse={() => setTab('Collection')} onFriends={() => setTab('Amis')} onSession={() => setTab('Parties')} />}
          {tab === 'Collection' && (
            <Collection
              owned={owned}
              wishlist={wishlist}
              ownedIds={ownedIds}
              wishlistIds={wishlistIds}
              onAddOwned={(game) => addToLibrary(game, 'owned')}
              onAddWishlist={(game) => addToLibrary(game, 'wishlist')}
              onOpenGame={setSelectedGame}
            />
          )}
          {tab === 'Parties' && <Sessions sessions={sessions} challenges={challenges} collection={owned} onOpenGame={setSelectedGame} />}
          {tab === 'Amis' && <Friends friends={friendsSeed} messages={messages} challenges={challenges} onOpenFriend={setSelectedFriend} onQuickPlan={quickPlanWithFriend} />}
          {tab === 'Profil' && <Profile displayName={displayName} session={session} stats={stats} owned={owned} wishlist={wishlist} sessions={sessions} onOpenAccount={() => setAccountOpen(true)} onOpenGame={setSelectedGame} />}
        </ScrollView>

        <View style={styles.nav}>
          {tabs.map(([label, icon]) => {
            const active = tab === label;
            const activeIcon = icon.replace('-outline', '') as keyof typeof Ionicons.glyphMap;
            return (
              <Pressable key={label} style={styles.navItem} onPress={() => setTab(label)} accessibilityRole="tab" accessibilityState={{ selected: active }}>
                <Ionicons name={active ? activeIcon : icon} size={22} color={active ? '#174D3B' : '#87958E'} />
                <Text style={[styles.navLabel, active && styles.navLabelActive]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

        <GameSheet
          game={selectedGame}
          owned={selectedGame ? ownedIds.includes(selectedGame.bggId) : false}
          wished={selectedGame ? wishlistIds.includes(selectedGame.bggId) : false}
          existingEntry={selectedGame ? collection.find((entry) => entry.game.bggId === selectedGame.bggId) : undefined}
          friends={friendsSeed}
          onClose={() => setSelectedGame(null)}
          onAddOwned={(game) => addToLibrary(game, 'owned')}
          onAddWishlist={(game) => addToLibrary(game, 'wishlist')}
          onSaveReview={saveReview}
          onAddSession={addSession}
          onAddChallenge={addChallenge}
        />
        <FriendSheet
          friend={selectedFriend}
          messages={selectedFriend ? messages.filter((message) => message.friendId === selectedFriend.id) : []}
          challenges={selectedFriend ? challenges.filter((challenge) => challenge.friend === selectedFriend.name) : []}
          onClose={() => setSelectedFriend(null)}
          onSendMessage={sendMessage}
          onQuickPlan={quickPlanWithFriend}
        />
        <AccountSheet session={session} visible={accountOpen} onClose={() => setAccountOpen(false)} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Home({ stats, nextSession, nextChallenge, recentGame, onBrowse, onFriends, onSession }: {
  stats: ReturnType<typeof buildStats>;
  nextSession?: GameSession;
  nextChallenge?: Challenge;
  recentGame?: CollectionEntry;
  onBrowse: () => void;
  onFriends: () => void;
  onSession: () => void;
}) {
  return (
    <>
      <LinearGradient colors={['#174D3B', '#237258']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
        <View style={styles.heroCopy}>
          <Text style={styles.heroEyebrow}>PROCHAINE TABLE</Text>
          <Text style={styles.heroTitle}>{nextChallenge?.game.name ?? nextSession?.game.name ?? 'Choisis un jeu'}</Text>
          <Text style={styles.heroMeta}>{nextChallenge ? `${nextChallenge.scheduledFor} - contre ${nextChallenge.friend}` : `${nextSession?.date ?? 'Depuis BGG'} - ${nextSession?.players.length ?? 0} joueurs`}</Text>
          <Pressable style={styles.heroButton} onPress={nextSession ? onSession : onBrowse}>
            <Text style={styles.heroButtonText}>{nextSession ? 'Voir les parties' : 'Explorer BGG'}</Text>
            <Ionicons name="arrow-forward" size={16} color="#143B2E" />
          </Pressable>
        </View>
        <View style={styles.dice}><Text style={styles.diceText}>{stats.owned}</Text></View>
      </LinearGradient>

      <View style={styles.dashboardGrid}>
        <MiniCard icon="library-outline" value={String(stats.owned)} label="jeux possedes" />
        <MiniCard icon="heart-outline" value={String(stats.wishlist)} label="envies" />
        <MiniCard icon="flash-outline" value={String(stats.challenges)} label="defis" />
      </View>

      <Text style={styles.sectionTitle}>A faire maintenant</Text>
      <View style={styles.actionRail}>
        <Pressable style={styles.actionTile} onPress={onBrowse}>
          <Ionicons name="search-outline" size={22} color="#237258" />
          <Text style={styles.actionTitle}>Trouver un jeu</Text>
          <Text style={styles.rowMeta}>Catalogue BGG</Text>
        </Pressable>
        <Pressable style={styles.actionTile} onPress={onFriends}>
          <Ionicons name="people-outline" size={22} color="#237258" />
          <Text style={styles.actionTitle}>Voir les amis</Text>
          <Text style={styles.rowMeta}>Chat + activite</Text>
        </Pressable>
      </View>

      {recentGame ? (
        <>
          <Text style={styles.sectionTitle}>Dernier jeu suivi</Text>
          <LibraryRow entry={recentGame} onOpenGame={() => undefined} />
        </>
      ) : null}
    </>
  );
}

function Collection({ owned, wishlist, ownedIds, wishlistIds, onAddOwned, onAddWishlist, onOpenGame }: {
  owned: CollectionEntry[];
  wishlist: CollectionEntry[];
  ownedIds: number[];
  wishlistIds: number[];
  onAddOwned: (game: CatalogGame) => void;
  onAddWishlist: (game: CatalogGame) => void;
  onOpenGame: (game: CatalogGame) => void;
}) {
  const [filter, setFilter] = useState<CollectionStatus>('owned');
  const [sort, setSort] = useState<'recent' | 'rating' | 'name'>('recent');
  const visible = [...(filter === 'owned' ? owned : wishlist)].sort((a, b) => {
    if (sort === 'rating') return (b.rating ?? b.game.rating ?? 0) - (a.rating ?? a.game.rating ?? 0);
    if (sort === 'name') return a.game.name.localeCompare(b.game.name);
    return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
  });

  return (
    <>
      <View style={styles.summaryBand}>
        <SummaryItem label="Collection" value={String(owned.length)} />
        <SummaryItem label="Wishlist" value={String(wishlist.length)} />
        <SummaryItem label="Note moyenne" value={averageRating(owned)} />
      </View>

      <CatalogSearch collectionIds={ownedIds} wishlistIds={wishlistIds} onAddOwned={onAddOwned} onAddWishlist={onAddWishlist} onOpenGame={onOpenGame} />

      <View style={styles.segmented}>
        <Pressable onPress={() => setFilter('owned')} style={[styles.segment, filter === 'owned' && styles.segmentActive]}>
          <Text style={[styles.segmentText, filter === 'owned' && styles.segmentTextActive]}>Collection</Text>
        </Pressable>
        <Pressable onPress={() => setFilter('wishlist')} style={[styles.segment, filter === 'wishlist' && styles.segmentActive]}>
          <Text style={[styles.segmentText, filter === 'wishlist' && styles.segmentTextActive]}>Wishlist</Text>
        </Pressable>
      </View>

      <View style={styles.filterRow}>
        {(['recent', 'rating', 'name'] as const).map((option) => (
          <Pressable key={option} onPress={() => setSort(option)} style={[styles.filterChip, sort === option && styles.filterChipActive]}>
            <Text style={[styles.filterText, sort === option && styles.filterTextActive]}>{option === 'recent' ? 'Recents' : option === 'rating' ? 'Notes' : 'Nom'}</Text>
          </Pressable>
        ))}
      </View>

      {visible.length === 0 ? <Empty icon={filter === 'owned' ? 'library-outline' : 'heart-outline'} title={filter === 'owned' ? 'Aucun jeu possede' : 'Wishlist vide'} body="Utilise les boutons sur les resultats BGG pour remplir cette liste." /> : null}
      {visible.map((entry) => <LibraryRow key={`${entry.status}-${entry.game.bggId}`} entry={entry} onOpenGame={onOpenGame} />)}
    </>
  );
}

function Sessions({ sessions, challenges, collection, onOpenGame }: { sessions: GameSession[]; challenges: Challenge[]; collection: CollectionEntry[]; onOpenGame: (game: CatalogGame) => void }) {
  return (
    <>
      <LinearGradient colors={['#E4F0E8', '#D5E9DD']} style={styles.panel}>
        <Ionicons name="calendar-outline" size={32} color="#174D3B" />
        <Text style={styles.panelTitle}>Defis et parties</Text>
        <Text style={styles.body}>{challenges.length} defi(s) planifie(s), {sessions.length} partie(s) jouee(s).</Text>
      </LinearGradient>

      <Text style={styles.sectionTitle}>Defis prevus</Text>
      {challenges.map((challenge) => (
        <Pressable key={challenge.id} style={styles.row} onPress={() => onOpenGame(challenge.game)}>
          <Text style={styles.rowTitle}>{challenge.game.name}</Text>
          <Text style={styles.rowMeta}>Contre {challenge.friend} - {challenge.scheduledFor} - {challenge.location}</Text>
          <StatusPill label={challenge.status} />
        </Pressable>
      ))}

      <Text style={styles.sectionTitle}>Historique</Text>
      {sessions.map((session) => (
        <Pressable key={session.id} style={styles.row} onPress={() => onOpenGame(session.game)}>
          <Text style={styles.rowTitle}>{session.game.name}</Text>
          <Text style={styles.rowMeta}>{session.winner} a gagne - {session.players.join(', ')}</Text>
          <Text style={styles.time}>{session.date}</Text>
        </Pressable>
      ))}

      <Text style={styles.sectionTitle}>Prets a jouer</Text>
      {collection.slice(0, 3).map((entry) => (
        <Pressable key={entry.game.bggId} style={styles.quickGame} onPress={() => onOpenGame(entry.game)}>
          <Ionicons name="play-circle-outline" size={22} color="#237258" />
          <Text style={styles.quickGameText}>{entry.game.name}</Text>
        </Pressable>
      ))}
    </>
  );
}

function Friends({ friends, messages, challenges, onOpenFriend, onQuickPlan }: {
  friends: Friend[];
  messages: Message[];
  challenges: Challenge[];
  onOpenFriend: (friend: Friend) => void;
  onQuickPlan: (friend: Friend) => void;
}) {
  return (
    <>
      <Text style={styles.body}>Ta liste d'amis. Clique sur une personne pour voir son profil, discuter, ou prevoir une activite.</Text>

      {friends.map((friend) => {
        const lastMessage = messages.find((message) => message.friendId === friend.id);
        const planned = challenges.filter((challenge) => challenge.friend === friend.name).length;
        return (
          <Pressable key={friend.id} style={styles.friendCard} onPress={() => onOpenFriend(friend)}>
            <View style={styles.friendInitial}><Text style={styles.avatarText}>{friend.name[0]}</Text></View>
            <View style={styles.activityCopy}>
              <View style={styles.friendTitleRow}>
                <Text style={styles.rowTitle}>{friend.name}</Text>
                <View style={[styles.presence, friend.status === 'online' && styles.presenceOnline]} />
              </View>
              <Text style={styles.rowMeta}>{lastMessage?.body ?? friend.favoriteGame}</Text>
              <Text style={styles.time}>{planned} activite(s) prevue(s)</Text>
            </View>
            <Pressable style={styles.roundIcon} onPress={() => onOpenFriend(friend)} accessibilityLabel="Ouvrir le chat">
              <Ionicons name="chatbubble-outline" size={20} color="#237258" />
            </Pressable>
            <Pressable style={styles.roundIconStrong} onPress={() => onQuickPlan(friend)} accessibilityLabel="Prevoir une activite">
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </Pressable>
          </Pressable>
        );
      })}
    </>
  );
}

function Profile({ displayName, session, stats, owned, wishlist, sessions, onOpenAccount, onOpenGame }: {
  displayName: string;
  session: Session | null;
  stats: ReturnType<typeof buildStats>;
  owned: CollectionEntry[];
  wishlist: CollectionEntry[];
  sessions: GameSession[];
  onOpenAccount: () => void;
  onOpenGame: (game: CatalogGame) => void;
}) {
  const bestGame = owned.slice().sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0))[0];
  return (
    <>
      <LinearGradient colors={['#19362B', '#237258']} style={styles.profileHero}>
        <View style={styles.profileAvatar}><Text style={styles.profileAvatarText}>{displayName[0]?.toUpperCase()}</Text></View>
        <View style={styles.profileCopy}>
          <Text style={styles.profileName}>{displayName}</Text>
          <Text style={styles.profileMeta}>{session?.user.email ?? 'Compte local de test'}</Text>
          <Pressable style={styles.heroButton} onPress={onOpenAccount}>
            <Text style={styles.heroButtonText}>{session ? 'Gerer le compte' : 'Se connecter'}</Text>
            <Ionicons name="shield-checkmark-outline" size={16} color="#143B2E" />
          </Pressable>
        </View>
      </LinearGradient>

      <View style={styles.dashboardGrid}>
        <MiniCard icon="library-outline" value={String(stats.owned)} label="collection" />
        <MiniCard icon="heart-outline" value={String(stats.wishlist)} label="wishlist" />
        <MiniCard icon="trophy-outline" value={String(sessions.length)} label="parties" />
      </View>

      <Text style={styles.sectionTitle}>Details du profil</Text>
      <View style={styles.detailList}>
        <DetailRow icon="mail-outline" label="Email" value={session?.user.email ?? 'Non connecte'} />
        <DetailRow icon="lock-closed-outline" label="Securite" value={session ? 'Session Supabase active' : 'Connexion requise'} />
        <DetailRow icon="star-outline" label="Jeu prefere" value={bestGame?.game.name ?? 'Pas encore assez de notes'} />
        <DetailRow icon="time-outline" label="Derniere activite" value={sessions[0]?.game.name ?? 'Aucune partie'} />
      </View>

      <Text style={styles.sectionTitle}>Meilleurs jeux</Text>
      {owned.slice(0, 3).map((entry) => <LibraryRow key={entry.game.bggId} entry={entry} onOpenGame={onOpenGame} />)}

      <Text style={styles.sectionTitle}>Wishlist visible</Text>
      {wishlist.length ? wishlist.slice(0, 3).map((entry) => <LibraryRow key={entry.game.bggId} entry={entry} onOpenGame={onOpenGame} />) : <Empty icon="heart-outline" title="Aucune envie" body="Ajoute des jeux depuis BGG pour remplir ton profil." />}
    </>
  );
}

function GameSheet({ game, owned, wished, existingEntry, friends, onClose, onAddOwned, onAddWishlist, onSaveReview, onAddSession, onAddChallenge }: {
  game: CatalogGame | null;
  owned: boolean;
  wished: boolean;
  existingEntry?: CollectionEntry;
  friends: Friend[];
  onClose: () => void;
  onAddOwned: (game: CatalogGame) => void;
  onAddWishlist: (game: CatalogGame) => void;
  onSaveReview: (game: CatalogGame, rating: number, review: string) => void;
  onAddSession: (game: CatalogGame, players: string[], winner: string) => void;
  onAddChallenge: (game: CatalogGame, friend: string, scheduledFor: string, location: string) => void;
}) {
  const [rating, setRating] = useState(8);
  const [review, setReview] = useState('');
  const [players, setPlayers] = useState(defaultPlayers.join(', '));
  const [winner, setWinner] = useState(defaultPlayers[0]);
  const [friend, setFriend] = useState(friends[0]?.name ?? '');
  const [scheduledFor, setScheduledFor] = useState('Vendredi - 20:30');
  const [location, setLocation] = useState('Chez moi');

  useEffect(() => {
    if (!game) return;
    setRating(existingEntry?.rating ?? 8);
    setReview(existingEntry?.review ?? '');
    setPlayers(defaultPlayers.join(', '));
    setWinner(defaultPlayers[0]);
    setFriend(friends[0]?.name ?? '');
    setScheduledFor('Vendredi - 20:30');
    setLocation('Chez moi');
  }, [existingEntry?.rating, existingEntry?.review, friends, game]);

  if (!game) return null;
  const playerList = players.split(',').map((player) => player.trim()).filter(Boolean);

  return (
    <Modal visible={Boolean(game)} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            {game.thumbnail ? <Image source={{ uri: game.thumbnail }} style={styles.cover} /> : <View style={styles.cover} />}
            <View style={styles.sheetCopy}>
              <Text style={styles.sheetTitle}>{game.name}</Text>
              <Text style={styles.rowMeta}>{gameMeta(game)}</Text>
              <Text style={styles.ratingLine}>BGG {game.rating?.toFixed(1) ?? '-'} / 10</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton} accessibilityLabel="Fermer">
              <Ionicons name="close" size={20} color="#19362B" />
            </Pressable>
          </View>

          <View style={styles.actions}>
            <Pressable style={[styles.actionButton, owned && styles.actionButtonDone]} onPress={() => onAddOwned(game)}>
              <Ionicons name={owned ? 'checkmark-circle' : 'library-outline'} size={19} color={owned ? '#237258' : '#FFFFFF'} />
              <Text style={[styles.actionButtonText, owned && styles.actionButtonTextDone]}>{owned ? 'Possede' : 'Collection'}</Text>
            </Pressable>
            <Pressable style={[styles.secondaryAction, wished && styles.wishlistDone]} onPress={() => onAddWishlist(game)}>
              <Ionicons name={wished ? 'heart' : 'heart-outline'} size={19} color={wished ? '#D2524B' : '#237258'} />
              <Text style={styles.secondaryActionText}>{wished ? 'Voulu' : 'Wishlist'}</Text>
            </Pressable>
          </View>

          <Text style={styles.formLabel}>Ton avis</Text>
          <View style={styles.ratingPicker}>
            {[6, 7, 8, 9, 10].map((value) => (
              <Pressable key={value} onPress={() => setRating(value)} style={[styles.ratingChip, rating === value && styles.ratingChipActive]}>
                <Text style={[styles.ratingChipText, rating === value && styles.ratingChipTextActive]}>{value}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={review} onChangeText={setReview} placeholder="Ton avis en une phrase" placeholderTextColor="#829088" multiline style={styles.textArea} />
          <Pressable style={styles.primaryButton} onPress={() => onSaveReview(game, rating, review)}>
            <Text style={styles.primaryButtonText}>Enregistrer l'avis</Text>
            <Ionicons name="star-outline" size={17} color="#FFFFFF" />
          </Pressable>

          <Text style={styles.formLabel}>Enregistrer une partie jouee</Text>
          <TextInput value={players} onChangeText={setPlayers} placeholder="Joueurs separes par des virgules" placeholderTextColor="#829088" style={styles.inputField} />
          <View style={styles.playerChips}>
            {playerList.map((player) => (
              <Pressable key={player} onPress={() => setWinner(player)} style={[styles.playerChip, winner === player && styles.playerChipActive]}>
                <Text style={[styles.playerChipText, winner === player && styles.playerChipTextActive]}>{player}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable style={styles.outlineButton} onPress={() => onAddSession(game, playerList, winner)}>
            <Text style={styles.outlineButtonText}>Valider la partie</Text>
          </Pressable>

          <Text style={styles.formLabel}>Defier un ami</Text>
          <View style={styles.playerChips}>
            {friends.map((target) => (
              <Pressable key={target.id} onPress={() => setFriend(target.name)} style={[styles.playerChip, friend === target.name && styles.playerChipActive]}>
                <Text style={[styles.playerChipText, friend === target.name && styles.playerChipTextActive]}>{target.name}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={scheduledFor} onChangeText={setScheduledFor} placeholder="Quand ?" placeholderTextColor="#829088" style={styles.inputField} />
          <TextInput value={location} onChangeText={setLocation} placeholder="Ou ?" placeholderTextColor="#829088" style={styles.inputField} />
          <Pressable style={styles.challengeButton} onPress={() => onAddChallenge(game, friend, scheduledFor, location)}>
            <Text style={styles.primaryButtonText}>Envoyer le defi</Text>
            <Ionicons name="flash-outline" size={17} color="#FFFFFF" />
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function FriendSheet({ friend, messages, challenges, onClose, onSendMessage, onQuickPlan }: {
  friend: Friend | null;
  messages: Message[];
  challenges: Challenge[];
  onClose: () => void;
  onSendMessage: (friendId: string, body: string) => void;
  onQuickPlan: (friend: Friend) => void;
}) {
  const [draft, setDraft] = useState('');
  if (!friend) return null;

  return (
    <Modal visible={Boolean(friend)} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
        <View style={styles.accountSheet}>
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.friendInitialLarge}><Text style={styles.profileAvatarText}>{friend.name[0]}</Text></View>
            <View style={styles.sheetCopy}>
              <Text style={styles.sheetTitle}>{friend.name}</Text>
              <Text style={styles.rowMeta}>{friend.handle} - {friend.status}</Text>
              <Text style={styles.ratingLine}>{friend.gamesTogether} parties ensemble - {friend.winRate}% winrate</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={20} color="#19362B" /></Pressable>
          </View>

          <View style={styles.detailList}>
            <DetailRow icon="dice-outline" label="Jeu prefere" value={friend.favoriteGame} />
            <DetailRow icon="time-outline" label="Derniere table" value={friend.lastPlayed} />
            <DetailRow icon="calendar-outline" label="Activites prevues" value={String(challenges.length)} />
          </View>

          <View style={styles.chatHeader}>
            <Text style={styles.sectionTitleInline}>Chat</Text>
            <Pressable style={styles.roundIconStrong} onPress={() => onQuickPlan(friend)} accessibilityLabel="Prevoir une activite">
              <Ionicons name="add" size={20} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.chatBox}>
            <View style={styles.chatInputRow}>
              <TextInput value={draft} onChangeText={setDraft} placeholder={`Ecrire a ${friend.name}`} placeholderTextColor="#829088" style={styles.chatInput} />
              <Pressable onPress={() => { onSendMessage(friend.id, draft); setDraft(''); }} style={styles.sendButton}>
                <Ionicons name="send" size={18} color="#FFFFFF" />
              </Pressable>
            </View>
            {messages.map((message) => (
              <View key={message.id} style={[styles.messageBubble, message.fromMe && styles.messageBubbleMine]}>
                <Text style={[styles.messageAuthor, message.fromMe && styles.messageAuthorMine]}>{message.author}</Text>
                <Text style={[styles.messageText, message.fromMe && styles.messageTextMine]}>{message.body}</Text>
              </View>
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function AccountSheet({ session, visible, onClose }: { session: Session | null; visible: boolean; onClose: () => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [message, setMessage] = useState('');

  async function submit() {
    if (!supabase) {
      setMessage('Supabase nest pas configure dans .env.');
      return;
    }
    if (password.length < 8) {
      setMessage('Utilise au moins 8 caracteres pour le mot de passe.');
      return;
    }
    const result = mode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName || email.split('@')[0] } } })
      : await supabase.auth.signInWithPassword({ email, password });
    if (result.error) setMessage(result.error.message);
    else setMessage(mode === 'signup' ? 'Compte cree. Verifie ton email Meepl.' : 'Connecte.');
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setMessage('Deconnecte.');
  }

  async function resetPassword() {
    if (!supabase) {
      setMessage('Supabase nest pas configure dans .env.');
      return;
    }
    if (!email.trim()) {
      setMessage('Entre ton email pour recevoir le lien de reset.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    setMessage(error ? error.message : 'Email de reinitialisation envoye.');
  }

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.modalBackdrop}>
        <ScrollView style={styles.accountSheet} contentContainerStyle={styles.accountContent} keyboardShouldPersistTaps="handled">
          <View style={styles.sheetHandle} />
          <View style={styles.sheetHeader}>
            <View style={styles.sheetCopy}>
              <Text style={styles.sheetTitle}>Compte Meepl</Text>
              <Text style={styles.rowMeta}>Connexion lisible, meme avec le clavier ouvert.</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeButton}><Ionicons name="close" size={20} color="#19362B" /></Pressable>
          </View>

          <View style={styles.securityBox}>
            <Ionicons name="shield-checkmark-outline" size={22} color="#237258" />
            <Text style={styles.securityText}>Supabase Auth gere les mots de passe. L'app garde seulement la cle publique, et les donnees sont isolees par RLS.</Text>
          </View>

          {session ? (
            <>
              <Text style={styles.formLabel}>Connecte avec</Text>
              <Text style={styles.accountEmail}>{session.user.email}</Text>
              <Pressable style={styles.outlineButton} onPress={signOut}>
                <Text style={styles.outlineButtonText}>Se deconnecter</Text>
              </Pressable>
            </>
          ) : (
            <>
              <View style={styles.segmented}>
                <Pressable onPress={() => setMode('signin')} style={[styles.segment, mode === 'signin' && styles.segmentActive]}>
                  <Text style={[styles.segmentText, mode === 'signin' && styles.segmentTextActive]}>Connexion</Text>
                </Pressable>
                <Pressable onPress={() => setMode('signup')} style={[styles.segment, mode === 'signup' && styles.segmentActive]}>
                  <Text style={[styles.segmentText, mode === 'signup' && styles.segmentTextActive]}>Inscription</Text>
                </Pressable>
              </View>
              {mode === 'signup' ? <TextInput value={displayName} onChangeText={setDisplayName} placeholder="Pseudo" placeholderTextColor="#829088" style={styles.inputField} returnKeyType="next" /> : null}
              <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" textContentType="emailAddress" placeholder="Email" placeholderTextColor="#829088" style={styles.inputField} returnKeyType="next" />
              <TextInput value={password} onChangeText={setPassword} secureTextEntry textContentType={mode === 'signin' ? 'password' : 'newPassword'} placeholder="Mot de passe" placeholderTextColor="#829088" style={styles.inputField} returnKeyType="done" onSubmitEditing={submit} />
              <Pressable style={styles.primaryButton} onPress={submit}>
                <Text style={styles.primaryButtonText}>{mode === 'signin' ? 'Se connecter' : 'Creer le compte'}</Text>
              </Pressable>
              {mode === 'signin' ? (
                <Pressable style={styles.textButton} onPress={resetPassword}>
                  <Text style={styles.textButtonText}>Mot de passe oublie</Text>
                </Pressable>
              ) : null}
            </>
          )}
          {message ? <Text style={styles.message}>{message}</Text> : null}
          {!isSupabaseConfigured ? <Text style={styles.message}>Ajoute les cles Supabase dans .env pour activer les vrais comptes.</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function LibraryRow({ entry, onOpenGame }: { entry: CollectionEntry; onOpenGame: (game: CatalogGame) => void }) {
  return (
    <Pressable style={styles.rowWithImage} onPress={() => onOpenGame(entry.game)}>
      {entry.game.thumbnail ? <Image source={{ uri: entry.game.thumbnail }} style={styles.smallCover} /> : <View style={styles.smallCover} />}
      <View style={styles.rowCopy}>
        <Text style={styles.rowTitle}>{entry.game.name}</Text>
        <Text style={styles.rowMeta}>{entry.status === 'owned' ? 'Dans ta collection' : 'Dans ta wishlist'} - BGG {entry.game.rating?.toFixed(1) ?? '-'}</Text>
        {entry.review ? <Text numberOfLines={2} style={styles.quote}>{entry.review}</Text> : null}
      </View>
      <Ionicons name={entry.status === 'owned' ? 'library-outline' : 'heart-outline'} size={20} color="#237258" />
    </Pressable>
  );
}

function MiniCard({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={styles.miniCard}>
      <Ionicons name={icon} size={20} color="#237258" />
      <Text style={styles.statNumber}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <View>
      <Text style={styles.summaryValue}>{value}</Text>
      <Text style={styles.summaryLabel}>{label}</Text>
    </View>
  );
}

function DetailRow({ icon, label, value }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Ionicons name={icon} size={20} color="#237258" />
      <View style={styles.activityCopy}>
        <Text style={styles.rowMeta}>{label}</Text>
        <Text style={styles.rowTitle}>{value}</Text>
      </View>
    </View>
  );
}

function Empty({ icon, title, body }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name={icon} size={28} color="#237258" />
      <Text style={styles.panelTitle}>{title}</Text>
      <Text style={styles.body}>{body}</Text>
    </View>
  );
}

function StatusPill({ label }: { label: string }) {
  return <View style={styles.statusPill}><Text style={styles.statusText}>{label}</Text></View>;
}

function gameMeta(game: CatalogGame) {
  return [
    game.year,
    game.minPlayers && game.maxPlayers ? `${game.minPlayers}-${game.maxPlayers} joueurs` : null,
    game.playingTime ? `${game.playingTime} min` : null,
  ].filter(Boolean).join(' - ');
}

function averageRating(entries: CollectionEntry[]) {
  const ratings = entries.map((entry) => entry.rating).filter((rating): rating is number => typeof rating === 'number');
  if (!ratings.length) return '-';
  return (ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length).toFixed(1);
}

function buildStats(owned: CollectionEntry[], wishlist: CollectionEntry[], sessions: GameSession[], challenges: Challenge[]) {
  const wins = sessions.filter((item) => item.winner.toLowerCase().includes('gregoire')).length;
  return {
    owned: owned.length,
    wishlist: wishlist.length,
    sessions: sessions.length,
    challenges: challenges.length,
    winRate: sessions.length ? Math.round((wins / sessions.length) * 100) : 0,
  };
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#F6F7F2' },
  page: { padding: 20, paddingBottom: 108 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 22 },
  kicker: { color: '#728079', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  title: { color: '#19362B', fontSize: 30, fontWeight: '800', marginTop: 3 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#19362B', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#F6F7F2', fontSize: 17, fontWeight: '800' },
  hero: { minHeight: 184, borderRadius: 24, padding: 22, overflow: 'hidden', flexDirection: 'row' },
  heroCopy: { flex: 1 },
  heroEyebrow: { color: '#BFE1CD', fontWeight: '800', fontSize: 10, letterSpacing: 1.1 },
  heroTitle: { color: 'white', fontSize: 25, fontWeight: '800', marginTop: 7 },
  heroMeta: { color: '#DDEFE5', fontSize: 13, marginTop: 5 },
  heroButton: { backgroundColor: '#F5F1E8', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, alignSelf: 'flex-start', marginTop: 18, flexDirection: 'row', gap: 8, alignItems: 'center' },
  heroButtonText: { color: '#143B2E', fontWeight: '800', fontSize: 12 },
  dice: { width: 70, height: 70, borderRadius: 18, backgroundColor: '#F4C95D', transform: [{ rotate: '13deg' }], alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  diceText: { color: '#174D3B', fontSize: 34, fontWeight: '900' },
  section: { marginTop: 28, marginBottom: 28 },
  sectionTitle: { color: '#19362B', fontSize: 19, fontWeight: '800', marginTop: 26, marginBottom: 9 },
  sectionTitleInline: { color: '#19362B', fontSize: 19, fontWeight: '800' },
  body: { color: '#728079', fontSize: 13, lineHeight: 19 },
  primaryButton: { marginTop: 15, backgroundColor: '#237258', borderRadius: 13, paddingVertical: 13, paddingHorizontal: 16, flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8 },
  challengeButton: { marginTop: 12, backgroundColor: '#D6A16D', borderRadius: 13, paddingVertical: 13, paddingHorizontal: 16, flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8 },
  primaryButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  dashboardGrid: { flexDirection: 'row', gap: 10, marginTop: 18 },
  miniCard: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 14, minHeight: 92 },
  actionRail: { flexDirection: 'row', gap: 12 },
  actionTile: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 15 },
  actionTitle: { color: '#19362B', fontSize: 14, fontWeight: '900', marginTop: 8 },
  stats: { backgroundColor: '#E7EFE9', borderRadius: 18, padding: 18, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 5 },
  statNumber: { color: '#174D3B', fontSize: 20, fontWeight: '900', marginTop: 8 },
  statLabel: { color: '#66766D', fontSize: 10, marginTop: 3, maxWidth: 80 },
  statDivider: { width: 1, height: 35, backgroundColor: '#C9D7CD' },
  panel: { borderRadius: 20, padding: 21, alignItems: 'flex-start' },
  panelTitle: { color: '#19362B', fontSize: 17, fontWeight: '800', marginTop: 11, marginBottom: 5 },
  outlineButton: { borderWidth: 1, borderColor: '#237258', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10, marginTop: 15, alignSelf: 'flex-start' },
  outlineButtonText: { color: '#237258', fontWeight: '800', fontSize: 12 },
  row: { backgroundColor: '#FFFFFF', borderRadius: 15, padding: 16, marginTop: 9 },
  rowWithImage: { backgroundColor: '#FFFFFF', borderRadius: 15, padding: 11, marginTop: 9, flexDirection: 'row', gap: 11, alignItems: 'center' },
  rowCopy: { flex: 1 },
  rowTitle: { color: '#19362B', fontWeight: '800', fontSize: 14 },
  rowMeta: { color: '#728079', fontSize: 12, marginTop: 4 },
  quote: { color: '#42564D', fontSize: 12, marginTop: 6, fontStyle: 'italic' },
  smallCover: { width: 48, height: 48, borderRadius: 10, backgroundColor: '#DCE2DA' },
  quickGame: { flexDirection: 'row', gap: 9, alignItems: 'center', padding: 13, backgroundColor: '#FFFFFF', borderRadius: 14, marginTop: 9 },
  quickGameText: { color: '#19362B', fontWeight: '800', flex: 1 },
  friendCard: { marginTop: 10, padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF', flexDirection: 'row', gap: 11, alignItems: 'center' },
  friendInitial: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#D6A16D', alignItems: 'center', justifyContent: 'center' },
  friendInitialLarge: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#D6A16D', alignItems: 'center', justifyContent: 'center' },
  friendTitleRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  presence: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#B8C1BB' },
  presenceOnline: { backgroundColor: '#237258' },
  roundIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#EEF4EF', alignItems: 'center', justifyContent: 'center' },
  roundIconStrong: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#237258', alignItems: 'center', justifyContent: 'center' },
  activityCopy: { flex: 1 },
  time: { color: '#9AA49E', fontSize: 11, marginTop: 7 },
  empty: { alignItems: 'center', padding: 24, marginTop: 14, borderRadius: 18, backgroundColor: '#E7EFE9' },
  nav: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 82, backgroundColor: '#FFFFFF', borderTopWidth: 1, borderTopColor: '#E4E9E4', flexDirection: 'row', justifyContent: 'space-around', paddingTop: 11 },
  navItem: { alignItems: 'center', minWidth: 50, gap: 3 },
  navLabel: { fontSize: 9, color: '#87958E', fontWeight: '600' },
  navLabelActive: { color: '#174D3B', fontWeight: '800' },
  segmented: { flexDirection: 'row', gap: 8, marginTop: 22, backgroundColor: '#E7EFE9', borderRadius: 14, padding: 4 },
  segment: { flex: 1, paddingVertical: 10, borderRadius: 11, alignItems: 'center' },
  segmentActive: { backgroundColor: '#FFFFFF' },
  segmentText: { color: '#728079', fontSize: 12, fontWeight: '800' },
  segmentTextActive: { color: '#174D3B' },
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  filterChip: { borderRadius: 99, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#E7EFE9' },
  filterChipActive: { backgroundColor: '#237258' },
  filterText: { color: '#237258', fontSize: 12, fontWeight: '800' },
  filterTextActive: { color: '#FFFFFF' },
  summaryBand: { backgroundColor: '#19362B', borderRadius: 18, padding: 17, flexDirection: 'row', justifyContent: 'space-between' },
  summaryValue: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  summaryLabel: { color: '#BFE1CD', fontSize: 11, marginTop: 3 },
  statusPill: { alignSelf: 'flex-start', backgroundColor: '#E4F0E8', borderRadius: 99, paddingHorizontal: 10, paddingVertical: 5, marginTop: 9 },
  statusText: { color: '#237258', fontSize: 11, fontWeight: '800' },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 20, marginBottom: 10 },
  chatBox: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 12 },
  chatInputRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  chatInput: { flex: 1, height: 43, borderRadius: 12, paddingHorizontal: 12, backgroundColor: '#F1F4F1', color: '#19362B' },
  sendButton: { width: 43, height: 43, borderRadius: 12, backgroundColor: '#237258', alignItems: 'center', justifyContent: 'center' },
  messageBubble: { backgroundColor: '#F1F4F1', borderRadius: 14, padding: 11, marginTop: 8, alignSelf: 'flex-start', maxWidth: '92%' },
  messageBubbleMine: { backgroundColor: '#237258', alignSelf: 'flex-end' },
  messageAuthor: { color: '#728079', fontSize: 11, fontWeight: '800', marginBottom: 3 },
  messageAuthorMine: { color: '#DDEFE5' },
  messageText: { color: '#19362B', fontSize: 13, lineHeight: 18 },
  messageTextMine: { color: '#FFFFFF' },
  profileHero: { borderRadius: 24, padding: 20, flexDirection: 'row', gap: 15, alignItems: 'center' },
  profileAvatar: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#F4C95D', alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { color: '#174D3B', fontSize: 28, fontWeight: '900' },
  profileCopy: { flex: 1 },
  profileName: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  profileMeta: { color: '#DDEFE5', fontSize: 12, marginTop: 4 },
  detailList: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 8 },
  detailRow: { flexDirection: 'row', gap: 12, padding: 12, alignItems: 'center' },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(25, 54, 43, 0.22)' },
  sheet: { backgroundColor: '#F6F7F2', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  sheetContent: { padding: 20, paddingBottom: 32 },
  accountSheet: { backgroundColor: '#F6F7F2', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '92%' },
  accountContent: { padding: 20, paddingBottom: 32 },
  sheetHandle: { width: 42, height: 5, borderRadius: 3, backgroundColor: '#D0DAD2', alignSelf: 'center', marginBottom: 16 },
  sheetHeader: { flexDirection: 'row', gap: 13, alignItems: 'flex-start' },
  cover: { width: 76, height: 76, borderRadius: 14, backgroundColor: '#DCE2DA' },
  sheetCopy: { flex: 1 },
  sheetTitle: { color: '#19362B', fontWeight: '900', fontSize: 20 },
  ratingLine: { color: '#237258', fontSize: 12, fontWeight: '800', marginTop: 7 },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', marginTop: 18, gap: 9, flexWrap: 'wrap' },
  actionButton: { backgroundColor: '#237258', borderRadius: 13, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 7, alignItems: 'center' },
  actionButtonDone: { backgroundColor: '#E4F0E8' },
  actionButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  actionButtonTextDone: { color: '#237258' },
  secondaryAction: { backgroundColor: '#EEF4EF', borderRadius: 13, paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', gap: 7, alignItems: 'center' },
  secondaryActionText: { color: '#237258', fontWeight: '800', fontSize: 12 },
  wishlistDone: { backgroundColor: '#F8E8E7' },
  formLabel: { color: '#19362B', fontSize: 13, fontWeight: '900', marginTop: 18, marginBottom: 9 },
  ratingPicker: { flexDirection: 'row', gap: 8 },
  ratingChip: { width: 42, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  ratingChipActive: { backgroundColor: '#237258' },
  ratingChipText: { color: '#237258', fontWeight: '900' },
  ratingChipTextActive: { color: '#FFFFFF' },
  textArea: { minHeight: 70, borderRadius: 14, padding: 13, backgroundColor: '#FFFFFF', color: '#19362B', textAlignVertical: 'top' },
  inputField: { height: 46, borderRadius: 13, paddingHorizontal: 13, backgroundColor: '#FFFFFF', color: '#19362B', marginTop: 8 },
  playerChips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 10 },
  playerChip: { borderRadius: 99, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#FFFFFF' },
  playerChipActive: { backgroundColor: '#237258' },
  playerChipText: { color: '#237258', fontSize: 12, fontWeight: '800' },
  playerChipTextActive: { color: '#FFFFFF' },
  securityBox: { backgroundColor: '#E7EFE9', borderRadius: 15, padding: 13, flexDirection: 'row', gap: 10, marginTop: 16 },
  securityText: { flex: 1, color: '#42564D', fontSize: 12, lineHeight: 17 },
  accountEmail: { color: '#19362B', fontSize: 15, fontWeight: '800' },
  textButton: { marginTop: 13, alignSelf: 'flex-start' },
  textButtonText: { color: '#237258', fontSize: 12, fontWeight: '900' },
  message: { color: '#728079', fontSize: 12, marginTop: 9 },
});
